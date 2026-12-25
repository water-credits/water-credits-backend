import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { rpc, Keypair, Transaction, TransactionBuilder, xdr } from '@stellar/stellar-sdk';

const DEFAULT_SIMULATION_SEED = Buffer.alloc(32);
/** Placeholder / empty secrets are treated as "not configured". */
export const STELLAR_BACKEND_SECRET_PLACEHOLDER = 'SDN...TODO';

export function isUsableBackendSecret(secret: string | undefined | null): boolean {
  if (!secret) {
    return false;
  }
  const trimmed = secret.trim();
  if (!trimmed || trimmed === STELLAR_BACKEND_SECRET_PLACEHOLDER) {
    return false;
  }
  try {
    Keypair.fromSecret(trimmed);
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class StellarClient {
  private readonly logger = new Logger(StellarClient.name);
  private server: rpc.Server;
  private keypair: Keypair;
  private readonly simulationKeypair: Keypair;
  private readonly signingReady: boolean;

  constructor(private configService: ConfigService) {
    const rpcUrl = this.configService.get<string>('stellar.rpcUrl')!;
    const backendSecret = this.configService.get<string>('stellar.backendSecret');
    const simulationSecret = this.configService.get<string>('stellar.simulationSecret');
    const requireSigningKey = this.configService.get<boolean>('stellar.requireSigningKey', false);

    this.server = new rpc.Server(rpcUrl);
    this.simulationKeypair = simulationSecret
      ? Keypair.fromSecret(simulationSecret)
      : Keypair.fromRawEd25519Seed(DEFAULT_SIMULATION_SEED);

    this.signingReady = isUsableBackendSecret(backendSecret);

    if (this.signingReady) {
      this.keypair = Keypair.fromSecret(backendSecret!.trim());
    } else {
      this.logger.warn(
        'STELLAR_BACKEND_SECRET not properly configured — backend-signed oracle writes will fail. ' +
          'Set a valid secret, or set STELLAR_REQUIRE_SIGNING_KEY=true to fail fast.',
      );

      if (requireSigningKey) {
        throw new Error(
          'STELLAR_BACKEND_SECRET is missing, placeholder, or invalid, and ' +
            'STELLAR_REQUIRE_SIGNING_KEY=true. Refusing to start.',
        );
      }

      this.keypair = Keypair.random();
    }
  }

  getServer(): rpc.Server {
    return this.server;
  }

  getKeypair(): Keypair {
    return this.keypair;
  }

  getSimulationKeypair(): Keypair {
    return this.simulationKeypair;
  }

  isSigningReady(): boolean {
    return this.signingReady;
  }

  private assertSendable(tx: Transaction): void {
    if (tx.source === this.simulationKeypair.publicKey()) {
      throw new Error('Simulation transactions must not be submitted');
    }
  }

  async simulateTx(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse> {
    return this.server.simulateTransaction(tx);
  }

  async prepareTx(tx: Transaction): Promise<Transaction> {
    return this.server.prepareTransaction(tx);
  }

  async sendTx(tx: Transaction): Promise<rpc.Api.GetTransactionResponse> {
    const { response } = await this.sendTxWithHash(tx);
    return response;
  }

  async sendTxWithHash(
    tx: Transaction,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    this.assertSendable(tx);
    const sendResponse = await this.server.sendTransaction(tx);
    if (sendResponse.status === 'ERROR') {
      throw new Error(`Transaction failed: ${JSON.stringify(sendResponse)}`);
    }

    const txHash = sendResponse.hash;
    let statusResponse = await this.server.getTransaction(txHash);
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts) {
      if (statusResponse.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        return { txHash, response: statusResponse };
      }

      if (statusResponse.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new Error(`Transaction failed: ${statusResponse.resultMetaXdr}`);
      }

      await new Promise((resolve) => setTimeout(resolve, 2000));
      statusResponse = await this.server.getTransaction(txHash);
      attempts++;
    }

    throw new Error(`Transaction polling timed out for ${txHash}`);
  }

  /**
   * Broadcast a client-signed (non-custodial) transaction XDR to Soroban RPC
   * and wait for confirmation.
   */
  async sendSignedXdr(
    signedXdr: string,
    networkPassphrase: string,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const parsed = TransactionBuilder.fromXDR(signedXdr, networkPassphrase);
    if (!(parsed instanceof Transaction)) {
      throw new Error('Expected a standard Soroban Transaction envelope');
    }
    return this.sendTxWithHash(parsed);
  }

  async getLedgerEntries(...keys: xdr.LedgerKey[]): Promise<rpc.Api.GetLedgerEntriesResponse> {
    return this.server.getLedgerEntries(...keys);
  }
}
