import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { StellarClient } from './stellar.client';
import {
  Account,
  Address,
  Contract,
  Horizon,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';
import { BigNumber } from 'bignumber.js';
import type { CreditMetadata } from './bindings/credit_token';
import type { RevealParams, RoundState, VerifiedClaim } from './bindings/mrv_oracle';
import type { ProjectInfo } from './bindings/project_registry';
import type { RetirementRecord } from './bindings/retirement_registry';

/** 7 SEP-41 decimals: 1.0000000 VWBC = 10_000_000 stroops = 1 m³ additional water benefit. */
export const CREDIT_STROOPS_PER_UNIT = new BigNumber('10000000');

export interface OracleReadingPayload {
  ph: number | null;
  turbidity: number | null;
  dissolvedOxygen: number | null;
  flowRate: number | null;
  nitrogen: number | null;
  phosphorus: number | null;
  temperature: number | null;
}

export interface CreditTokenStats {
  totalSupply: BigNumber;
  totalRetired: BigNumber;
  everMinted?: BigNumber;
}

export interface PreparedTransaction {
  unsignedXdr: string;
  networkPassphrase: string;
}

export interface RegisterProjectOnChainParams {
  name: string;
  tokenSymbol: string;
  hydrobasinsId: string;
  latitude: number;
  longitude: number;
  methodologyId: string;
  baselineSpecCid: string;
  ownerAddress: string;
  areaHectares: number;
  vintageYear: number;
  annualCapM3: number;
}

@Injectable()
export class StellarService {
  private readonly logger = new Logger(StellarService.name);
  private horizon: Horizon.Server;

  constructor(
    private readonly configService: ConfigService,
    private readonly stellarClient: StellarClient,
  ) {
    const horizonUrl = this.configService.get<string>('stellar.horizonUrl')!;
    this.horizon = new Horizon.Server(horizonUrl);
  }

  async getAccount(address: string): Promise<Horizon.AccountResponse> {
    return this.horizon.loadAccount(address);
  }

  private async buildAccount(keypair: Keypair): Promise<Horizon.AccountResponse> {
    return this.getAccount(keypair.publicKey());
  }

  async getNetwork(): Promise<{ passphrase: string; rpcUrl: string; network: string }> {
    return {
      network: this.configService.get<string>('stellar.network') || 'testnet',
      passphrase: this.configService.get<string>('stellar.passphrase')!,
      rpcUrl: this.configService.get<string>('stellar.rpcUrl')!,
    };
  }

  getExplorerTxUrl(txHash: string): string {
    const network = this.configService.get<string>('stellar.network') || 'testnet';
    const segment = network === 'public' || network === 'mainnet' ? 'public' : 'testnet';
    return `https://stellar.expert/explorer/${segment}/tx/${txHash}`;
  }

  // ── Low-level Soroban Invocation Helpers ──

  private async callReadOnly(
    contractId: string,
    method: string,
    args: xdr.ScVal[] = [],
  ): Promise<unknown> {
    const network = await this.getNetwork();
    const contract = new Contract(contractId);
    const tx = new TransactionBuilder(
      new Account(this.stellarClient.getSimulationKeypair().publicKey(), '0'),
      {
        fee: '100',
        networkPassphrase: network.passphrase,
      },
    )
      .addOperation(contract.call(method, ...args))
      .setTimeout(0)
      .build();

    const simulation = await this.stellarClient.simulateTx(tx);
    if (rpc.Api.isSimulationError(simulation)) {
      throw new Error(`Simulation failed (${method}): ${simulation.error}`);
    }

    if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result) {
      return null;
    }

    return scValToNative(simulation.result.retval);
  }

  private async invokeContractWithHash(
    contractId: string,
    method: string,
    args: xdr.ScVal[] = [],
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const keypair = this.stellarClient.getKeypair();
    const network = await this.getNetwork();
    const account = await this.buildAccount(keypair);

    const contract = new Contract(contractId);
    let tx = new TransactionBuilder(account, {
      fee: '100',
      networkPassphrase: network.passphrase,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(30)
      .build();

    tx = await this.stellarClient.prepareTx(tx);
    tx.sign(keypair);

    return this.stellarClient.sendTxWithHash(tx);
  }

  private async invokeContract(
    contractId: string,
    method: string,
    args: xdr.ScVal[] = [],
  ): Promise<rpc.Api.GetTransactionResponse> {
    const { response } = await this.invokeContractWithHash(contractId, method, args);
    return response;
  }

  /**
   * Build and simulate an unsigned Soroban transaction for non-custodial
   * client-side wallet signing (Freighter / LOBSTR / xBull).
   */
  private async prepareUnsignedContractTx(
    sourcePublicKey: string,
    contractId: string,
    method: string,
    args: xdr.ScVal[],
  ): Promise<PreparedTransaction> {
    const network = await this.getNetwork();
    const account = await this.getAccount(sourcePublicKey);
    const contract = new Contract(contractId);

    let tx = new TransactionBuilder(account, {
      fee: '100',
      networkPassphrase: network.passphrase,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(300)
      .build();

    tx = await this.stellarClient.prepareTx(tx);
    return {
      unsignedXdr: tx.toXDR(),
      networkPassphrase: network.passphrase,
    };
  }

  async submitSignedTransaction(
    signedXdr: string,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const network = await this.getNetwork();
    return this.stellarClient.sendSignedXdr(signedXdr, network.passphrase);
  }

  // ── SEP-41 Credit Token (aligned with bindings/credit_token.ts) ──

  toStroops(amountCredits: BigNumber | number | string): bigint {
    const bn = BigNumber.isBigNumber(amountCredits) ? amountCredits : new BigNumber(amountCredits);
    return BigInt(
      bn.multipliedBy(CREDIT_STROOPS_PER_UNIT).integerValue(BigNumber.ROUND_FLOOR).toFixed(0),
    );
  }

  fromStroops(stroops: bigint | string | number): BigNumber {
    return new BigNumber(stroops.toString()).dividedBy(CREDIT_STROOPS_PER_UNIT);
  }

  async getBalance(tokenId: string, address: string): Promise<BigNumber> {
    const result = await this.callReadOnly(tokenId, 'balance', [new Address(address).toScVal()]);
    return this.fromStroops((result as bigint | string | number) ?? 0);
  }

  async getTotalSupply(tokenId: string): Promise<BigNumber> {
    const result = await this.callReadOnly(tokenId, 'total_supply');
    return this.fromStroops((result as bigint | string | number) ?? 0);
  }

  async getTotalRetired(tokenId: string): Promise<BigNumber> {
    const result = await this.callReadOnly(tokenId, 'total_retired');
    return this.fromStroops((result as bigint | string | number) ?? 0);
  }

  async getEverMinted(tokenId: string): Promise<BigNumber> {
    const result = await this.callReadOnly(tokenId, 'ever_minted');
    return this.fromStroops((result as bigint | string | number) ?? 0);
  }

  async getTokenMetadata(tokenId: string): Promise<CreditMetadata | null> {
    return (await this.callReadOnly(tokenId, 'metadata')) as CreditMetadata | null;
  }

  /**
   * Fetches accurate token supply stats via read-only Soroban simulations
   * (avoiding the legacy persistent-vs-instance ledger key mismatch).
   */
  async batchGetTokenStats(tokenAddresses: string[]): Promise<Map<string, CreditTokenStats>> {
    const unique = [...new Set(tokenAddresses)];
    const stats = new Map<string, CreditTokenStats>();

    await Promise.all(
      unique.map(async (address) => {
        try {
          const [totalSupply, totalRetired, everMinted] = await Promise.all([
            this.getTotalSupply(address),
            this.getTotalRetired(address),
            this.getEverMinted(address),
          ]);
          stats.set(address, { totalSupply, totalRetired, everMinted });
        } catch (err) {
          this.logger.warn(
            `Failed to read SEP-41 token stats for ${address}: ${(err as Error).message}`,
          );
          stats.set(address, {
            totalSupply: new BigNumber(0),
            totalRetired: new BigNumber(0),
            everMinted: new BigNumber(0),
          });
        }
      }),
    );

    return stats;
  }

  async getTokenCreditDetails(
    tokenId: string,
    address: string | null,
  ): Promise<{ balance: BigNumber | null; totalSupply: BigNumber; totalRetired: BigNumber }> {
    const [balance, totalSupply, totalRetired] = await Promise.all([
      address ? this.getBalance(tokenId, address) : Promise.resolve(null),
      this.getTotalSupply(tokenId),
      this.getTotalRetired(tokenId),
    ]);
    return { balance, totalSupply, totalRetired };
  }

  /**
   * Non-custodial two-phase retirement preparation:
   * Builds and simulates an unsigned `credit_token::retire(holder, amount, beneficiary, purpose, metadata_uri)`
   * transaction for the credit holder's Stellar wallet to sign.
   */
  async prepareRetireTransaction(
    tokenId: string,
    holderAddress: string,
    amountCredits: BigNumber | number,
    beneficiary: string,
    purpose: string,
    metadataUri: string,
  ): Promise<PreparedTransaction> {
    const amountStroops = this.toStroops(amountCredits);
    return this.prepareUnsignedContractTx(holderAddress, tokenId, 'retire', [
      new Address(holderAddress).toScVal(),
      nativeToScVal(amountStroops, { type: 'i128' }),
      nativeToScVal(beneficiary, { type: 'string' }),
      nativeToScVal(purpose, { type: 'string' }),
      nativeToScVal(metadataUri, { type: 'string' }),
    ]);
  }

  /**
   * Legacy server-signed retirement path (used only when a server-managed
   * custodian wallet explicitly invokes retire on its own balance).
   */
  async retireCreditsWithHash(
    tokenId: string,
    amount: BigNumber,
    purpose: string,
    metadataUri: string,
    beneficiary = 'Protocol Retiree',
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const holder = this.stellarClient.getKeypair().publicKey();
    const amountStroops = this.toStroops(amount);
    return this.invokeContractWithHash(tokenId, 'retire', [
      new Address(holder).toScVal(),
      nativeToScVal(amountStroops, { type: 'i128' }),
      nativeToScVal(beneficiary, { type: 'string' }),
      nativeToScVal(purpose, { type: 'string' }),
      nativeToScVal(metadataUri, { type: 'string' }),
    ]);
  }

  // ── Unified Project Registry (aligned with bindings/project_registry.ts) ──

  async getProject(registryId: string, projectIdHex: string): Promise<ProjectInfo | null> {
    const idBytes = Buffer.from(projectIdHex.replace(/^0x/, ''), 'hex');
    return (await this.callReadOnly(registryId, 'get_project', [
      nativeToScVal(idBytes, { type: 'bytes' }),
    ])) as ProjectInfo | null;
  }

  async registerProject(
    registryId: string,
    params: RegisterProjectOnChainParams,
  ): Promise<{ txHash: string; projectIdHex: string; creditTokenAddress: string }> {
    const admin = this.stellarClient.getKeypair().publicKey();
    const { txHash, response } = await this.invokeContractWithHash(registryId, 'register_project', [
      new Address(admin).toScVal(),
      nativeToScVal(params.name, { type: 'string' }),
      nativeToScVal(params.tokenSymbol, { type: 'string' }),
      nativeToScVal(params.hydrobasinsId, { type: 'string' }),
      nativeToScVal(BigInt(Math.round(params.latitude * 1_000_000)), { type: 'i64' }),
      nativeToScVal(BigInt(Math.round(params.longitude * 1_000_000)), { type: 'i64' }),
      nativeToScVal(params.methodologyId, { type: 'string' }),
      nativeToScVal(params.baselineSpecCid, { type: 'string' }),
      new Address(params.ownerAddress).toScVal(),
      nativeToScVal(BigInt(Math.max(1, Math.round(params.areaHectares))), { type: 'u64' }),
      nativeToScVal(params.vintageYear, { type: 'u32' }),
      nativeToScVal(this.toStroops(params.annualCapM3), { type: 'i128' }),
    ]);

    const ok = response as rpc.Api.GetSuccessfulTransactionResponse;
    if (!ok.returnValue) {
      throw new Error('project_registry::register_project did not return ProjectInfo');
    }
    const info = scValToNative(ok.returnValue) as {
      id: Uint8Array | Buffer;
      credit_token: string;
    };
    const projectIdHex = Buffer.from(info.id).toString('hex');
    const creditTokenAddress = String(info.credit_token);
    return { txHash, projectIdHex, creditTokenAddress };
  }

  async setProjectStatus(
    registryId: string,
    projectIdHex: string,
    newStatus: string,
  ): Promise<{ txHash: string }> {
    const admin = this.stellarClient.getKeypair().publicKey();
    const idBytes = Buffer.from(projectIdHex.replace(/^0x/, ''), 'hex');
    const { txHash } = await this.invokeContractWithHash(registryId, 'update_status', [
      new Address(admin).toScVal(),
      nativeToScVal(idBytes, { type: 'bytes' }),
      nativeToScVal(newStatus, { type: 'string' }),
    ]);
    return { txHash };
  }

  // ── VWBA v2.0 MRV Oracle (aligned with bindings/mrv_oracle.ts) ──

  async getVerifierNonce(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    verifierAddress: string,
  ): Promise<number> {
    const result = await this.callReadOnly(oracleContractId, 'get_verifier_nonce', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      new Address(verifierAddress).toScVal(),
    ]);
    return Number(result ?? 0);
  }

  /** Backward-compatible helper using project_id SHA-256 hash when UUID string is supplied. */
  async getOracleNonce(
    oracleContractId: string,
    oracleAddress: string,
    projectIdHex?: string,
  ): Promise<number> {
    const projectBytes = projectIdHex
      ? Buffer.from(projectIdHex.replace(/^0x/, ''), 'hex')
      : Buffer.alloc(32);
    return this.getVerifierNonce(oracleContractId, projectBytes, oracleAddress);
  }

  async openMrvRound(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    periodStart: number,
    periodEnd: number,
    methodologyHash: Buffer,
  ): Promise<{ txHash: string; roundId: number }> {
    const caller = this.stellarClient.getKeypair().publicKey();
    const { txHash, response } = await this.invokeContractWithHash(oracleContractId, 'open_round', [
      new Address(caller).toScVal(),
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(periodStart), { type: 'u64' }),
      nativeToScVal(BigInt(periodEnd), { type: 'u64' }),
      nativeToScVal(methodologyHash, { type: 'bytes' }),
    ]);
    const ok = response as rpc.Api.GetSuccessfulTransactionResponse;
    const roundId = ok.returnValue ? Number(scValToNative(ok.returnValue)) : 0;
    return { txHash, roundId };
  }

  async computeMrvCommitment(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
    nonce: number,
    netAdditionalM3Stroops: bigint,
    nitrogenRemovedG: bigint,
    phosphorusRemovedG: bigint,
    evidenceCid: string,
    salt: Buffer,
  ): Promise<Buffer> {
    const res = await this.callReadOnly(oracleContractId, 'commitment_hash', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
      nativeToScVal(BigInt(nonce), { type: 'u64' }),
      nativeToScVal(netAdditionalM3Stroops, { type: 'i128' }),
      nativeToScVal(nitrogenRemovedG, { type: 'i128' }),
      nativeToScVal(phosphorusRemovedG, { type: 'i128' }),
      nativeToScVal(evidenceCid, { type: 'string' }),
      nativeToScVal(salt, { type: 'bytes' }),
    ]);
    return Buffer.from(res as Uint8Array);
  }

  async commitMrvClaim(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
    nonce: number,
    commitment: Buffer,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const verifier = this.stellarClient.getKeypair().publicKey();
    return this.invokeContractWithHash(oracleContractId, 'commit_claim', [
      new Address(verifier).toScVal(),
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
      nativeToScVal(BigInt(nonce), { type: 'u64' }),
      nativeToScVal(commitment, { type: 'bytes' }),
    ]);
  }

  async beginMrvReveal(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    return this.invokeContractWithHash(oracleContractId, 'begin_reveal', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
    ]);
  }

  async revealMrvClaim(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
    params: RevealParams,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const verifier = this.stellarClient.getKeypair().publicKey();
    const paramsVal = nativeToScVal({
      evidence_cid: params.evidence_cid,
      net_additional_m3: params.net_additional_m3,
      nitrogen_removed_g: params.nitrogen_removed_g,
      nonce: params.nonce,
      phosphorus_removed_g: params.phosphorus_removed_g,
      salt: params.salt,
    });
    return this.invokeContractWithHash(oracleContractId, 'reveal_claim', [
      new Address(verifier).toScVal(),
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
      paramsVal,
    ]);
  }

  async finalizeMrvRound(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    return this.invokeContractWithHash(oracleContractId, 'finalize_round', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
    ]);
  }

  async getMrvRound(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    roundId: number,
  ): Promise<RoundState | null> {
    return (await this.callReadOnly(oracleContractId, 'get_round', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(roundId), { type: 'u64' }),
    ])) as RoundState | null;
  }

  async getMrvClaimHistory(
    oracleContractId: string,
    projectIdBytes32: Buffer,
    offset = 0,
    limit = 20,
  ): Promise<VerifiedClaim[]> {
    const res = await this.callReadOnly(oracleContractId, 'get_claim_history', [
      nativeToScVal(projectIdBytes32, { type: 'bytes' }),
      nativeToScVal(BigInt(offset), { type: 'u64' }),
      nativeToScVal(limit, { type: 'u32' }),
    ]);
    return (res as VerifiedClaim[]) ?? [];
  }

  /**
   * High-level commit helper preserved for OracleProcessor compatibility:
   * commits a VWBA claim hash to `mrv_oracle::commit_claim` on-chain.
   */
  async submitReading(
    oracleContractId: string,
    projectId: string,
    _reading: OracleReadingPayload,
    nonce: number,
    options?: {
      roundId?: number;
      commitment?: Buffer;
    },
  ): Promise<{ txHash: string; response: rpc.Api.GetTransactionResponse }> {
    const projectBytes = /^[0-9a-fA-F]{64}$/.test(projectId)
      ? Buffer.from(projectId, 'hex')
      : Buffer.from(createHash('sha256').update(projectId).digest());
    const roundId = options?.roundId ?? 1;
    const commitment =
      options?.commitment ??
      Buffer.from(createHash('sha256').update(`${projectId}:${roundId}:${nonce}`).digest());
    return this.commitMrvClaim(oracleContractId, projectBytes, roundId, nonce, commitment);
  }

  // ── Retirement Registry (aligned with bindings/retirement_registry.ts) ──

  async getRetirementRecord(
    registryId: string,
    recordId: number,
  ): Promise<RetirementRecord | null> {
    return (await this.callReadOnly(registryId, 'get_record', [
      nativeToScVal(BigInt(recordId), { type: 'u64' }),
    ])) as RetirementRecord | null;
  }

  async getBasinTotalRetired(registryId: string, hydrobasinsId: string): Promise<BigNumber> {
    const res = await this.callReadOnly(registryId, 'basin_total_retired', [
      nativeToScVal(hydrobasinsId, { type: 'string' }),
    ]);
    return this.fromStroops((res as bigint | string | number) ?? 0);
  }

  // ── Governance (aligned with bindings/governance.ts) ──

  async getProtocolConfig(governanceId: string): Promise<unknown> {
    return this.callReadOnly(governanceId, 'get_config');
  }

  async prepareVoteTransaction(
    governanceId: string,
    voterAddress: string,
    proposalId: number,
    support: boolean,
  ): Promise<PreparedTransaction> {
    return this.prepareUnsignedContractTx(voterAddress, governanceId, 'vote', [
      new Address(voterAddress).toScVal(),
      nativeToScVal(BigInt(proposalId), { type: 'u64' }),
      nativeToScVal(support, { type: 'bool' }),
    ]);
  }

  async createProposal(
    governanceId: string,
    title: string,
    description: string,
    _action: Record<string, unknown>,
  ): Promise<number> {
    const proposer = this.stellarClient.getKeypair().publicKey();
    const response = (await this.invokeContract(governanceId, 'propose', [
      new Address(proposer).toScVal(),
      nativeToScVal(title, { type: 'string' }),
      nativeToScVal(description, { type: 'string' }),
      xdr.ScVal.scvVec([]),
      nativeToScVal(false, { type: 'bool' }),
    ])) as rpc.Api.GetSuccessfulTransactionResponse | null | undefined;

    if (
      !response ||
      response.status !== rpc.Api.GetTransactionStatus.SUCCESS ||
      response.returnValue === undefined
    ) {
      throw new Error('Governance propose() did not return a proposal id');
    }

    const proposalId = Number(scValToNative(response.returnValue));
    if (!Number.isFinite(proposalId)) {
      throw new Error(`Governance propose() returned an unexpected value: ${String(proposalId)}`);
    }
    return proposalId;
  }

  async vote(governanceId: string, proposalId: number, support: boolean): Promise<unknown> {
    const voter = this.stellarClient.getKeypair().publicKey();
    return this.invokeContract(governanceId, 'vote', [
      new Address(voter).toScVal(),
      nativeToScVal(BigInt(proposalId), { type: 'u64' }),
      nativeToScVal(support, { type: 'bool' }),
    ]);
  }

  async execute(governanceId: string, proposalId: number): Promise<unknown> {
    const executor = this.stellarClient.getKeypair().publicKey();
    return this.invokeContract(governanceId, 'execute', [
      new Address(executor).toScVal(),
      nativeToScVal(BigInt(proposalId), { type: 'u64' }),
    ]);
  }

  async getEvents(filter: {
    startLedger?: number;
    contractIds?: string[];
    topics?: string[][];
  }): Promise<unknown[]> {
    const startLedger =
      filter.startLedger ?? (await this.stellarClient.getServer().getLatestLedger()).sequence;
    const response = await this.stellarClient.getServer().getEvents({
      startLedger,
      filters:
        filter.contractIds?.map((id) => ({
          contractIds: [id],
          topics: filter.topics,
        })) || [],
    });
    return response.events;
  }
}
