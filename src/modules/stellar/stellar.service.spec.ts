import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Keypair, nativeToScVal, rpc } from '@stellar/stellar-sdk';
import { BigNumber } from 'bignumber.js';
import { StellarService, CREDIT_STROOPS_PER_UNIT } from './stellar.service';
import { StellarClient } from './stellar.client';

describe('StellarService (Soroban Protocol 30 / SEP-41)', () => {
  let service: StellarService;
  const simulationKeypair = Keypair.random();
  const signingKeypair = Keypair.random();
  const contractId = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

  const mockStellarClient = {
    getSimulationKeypair: jest.fn(() => simulationKeypair),
    getKeypair: jest.fn(() => signingKeypair),
    simulateTx: jest.fn(),
    prepareTx: jest.fn(async (tx) => tx),
    sendTxWithHash: jest.fn(),
    sendSignedXdr: jest.fn(),
    getServer: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      const map: Record<string, string> = {
        'stellar.network': 'testnet',
        'stellar.horizonUrl': 'https://horizon-testnet.stellar.org',
        'stellar.rpcUrl': 'https://soroban-testnet.stellar.org',
        'stellar.passphrase': 'Test SDF Network ; September 2015',
      };
      return map[key];
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StellarService,
        { provide: StellarClient, useValue: mockStellarClient },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<StellarService>(StellarService);
  });

  it('converts between human m³ credits and 7-decimal SEP-41 stroops accurately', () => {
    expect(service.toStroops(125.5)).toBe(1_255_000_000n);
    expect(service.fromStroops(1_255_000_000n).toNumber()).toBe(125.5);
    expect(CREDIT_STROOPS_PER_UNIT.toFixed(0)).toBe('10000000');
  });

  it('reads SEP-41 balance, total_supply, total_retired, and ever_minted cleanly', async () => {
    mockStellarClient.simulateTx
      .mockResolvedValueOnce({
        id: '1',
        latestLedger: 100,
        transactionData: '',
        result: { retval: nativeToScVal(500_000_000n, { type: 'i128' }) },
      })
      .mockResolvedValueOnce({
        id: '2',
        latestLedger: 100,
        transactionData: '',
        result: { retval: nativeToScVal(1_250_000_000n, { type: 'i128' }) },
      })
      .mockResolvedValueOnce({
        id: '3',
        latestLedger: 100,
        transactionData: '',
        result: { retval: nativeToScVal(250_000_000n, { type: 'i128' }) },
      })
      .mockResolvedValueOnce({
        id: '4',
        latestLedger: 100,
        transactionData: '',
        result: { retval: nativeToScVal(1_500_000_000n, { type: 'i128' }) },
      });

    const holder = Keypair.random().publicKey();
    expect((await service.getBalance(contractId, holder)).toNumber()).toBe(50);
    expect((await service.getTotalSupply(contractId)).toNumber()).toBe(125);
    expect((await service.getTotalRetired(contractId)).toNumber()).toBe(25);
    expect((await service.getEverMinted(contractId)).toNumber()).toBe(150);
  });

  it('builds a non-custodial unsigned retire() XDR for wallet signing', async () => {
    const holder = Keypair.random().publicKey();
    jest.spyOn(service, 'getAccount').mockResolvedValue({
      accountId: () => holder,
      sequenceNumber: () => '100',
      incrementSequenceNumber: () => {},
    } as never);

    const prepared = await service.prepareRetireTransaction(
      contractId,
      holder,
      new BigNumber(25),
      'Acme Corp',
      'FY2026 Water Positive',
      'ipfs://bafycert',
    );

    expect(prepared.unsignedXdr).toBeTruthy();
    expect(prepared.networkPassphrase).toBe('Test SDF Network ; September 2015');
    expect(mockStellarClient.prepareTx).toHaveBeenCalledTimes(1);
    expect(mockStellarClient.sendTxWithHash).not.toHaveBeenCalled();
  });

  it('broadcasts a wallet-signed XDR via sendSignedXdr', async () => {
    mockStellarClient.sendSignedXdr.mockResolvedValue({
      txHash: 'abc123',
      response: { status: rpc.Api.GetTransactionStatus.SUCCESS },
    });

    const res = await service.submitSignedTransaction('AAAA_SIGNED_XDR');
    expect(res.txHash).toBe('abc123');
    expect(mockStellarClient.sendSignedXdr).toHaveBeenCalledWith(
      'AAAA_SIGNED_XDR',
      'Test SDF Network ; September 2015',
    );
  });
});
