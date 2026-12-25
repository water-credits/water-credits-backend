import { RetirementCertificate, CreditMetadata, ContractEvent } from './types';
import {
  Spec,
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  ExternalExecutableRef,
} from '@stellar/stellar-sdk/contract';
import { Address, xdr } from '@stellar/stellar-sdk';

export interface Client {
  burn(
    args: { from: string | Address; amount: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  name(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  admin(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  pause(
    args: { caller: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  minter(options?: MethodOptions): Promise<AssembledTransaction<string | null>>;
  paused(options?: MethodOptions): Promise<AssembledTransaction<boolean>>;
  /**
   * Permanently retire water credits held by `holder` and record an immutable
   * Stewardship Certificate in the global `retirement_registry`.
   */
  retire(
    args: {
      holder: string | Address;
      amount: bigint;
      beneficiary: string;
      purpose: string;
      metadata_uri: string;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<RetirementCertificate>>;
  symbol(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  approve(
    args: {
      from: string | Address;
      spender: string | Address;
      amount: bigint;
      live_until_ledger: number;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  balance(
    args: { id: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  unpause(
    args: { caller: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  upgrade(
    args: { admin: string | Address; new_wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  decimals(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  metadata(options?: MethodOptions): Promise<AssembledTransaction<CreditMetadata>>;
  transfer(
    args: { from: string | Address; to: string | Address; amount: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  allowance(
    args: { from: string | Address; spender: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  burn_from(
    args: { spender: string | Address; from: string | Address; amount: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Initialize the SEP-41 Water Benefit Credit token for a registered watershed project.
   */
  initialize(
    args: {
      admin: string | Address;
      name: string;
      symbol: string;
      project_id: Uint8Array;
      hydrobasins_id: string;
      methodology_id: string;
      vintage_year: number;
      max_supply: bigint;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  max_supply(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  set_minter(
    args: { admin: string | Address; minter: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  ever_minted(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  accept_admin(
    args: { new_admin: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  total_burned(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  total_supply(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * Mint verified water benefit credits backed by an MRV attestation claim and IPFS evidence CID.
   */
  mint_verified(
    args: {
      minter: string | Address;
      to: string | Address;
      amount: bigint;
      claim_id: bigint;
      evidence_cid: string;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  propose_admin(
    args: { admin: string | Address; new_admin: string | Address; delay_secs: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  total_retired(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  transfer_from(
    args: {
      spender: string | Address;
      from: string | Address;
      to: string | Address;
      amount: bigint;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  set_max_supply(
    args: { admin: string | Address; max: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_certificate(
    args: { index: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<RetirementCertificate | null>>;
  certificate_count(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  set_pause_guardian(
    args: { admin: string | Address; guardian: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  set_require_registry(
    args: { admin: string | Address; require: boolean },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  cancel_admin_proposal(
    args: { admin: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  set_retirement_registry(
    args: { admin: string | Address; registry: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        'AAAAAAAAAAAAAAAEYnVybgAAAAIAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAA',
        'AAAAAAAAAAAAAAAEbmFtZQAAAAAAAAABAAAAEA==',
        'AAAAAAAAAAAAAAAFYWRtaW4AAAAAAAAAAAAAAQAAABM=',
        'AAAAAAAAAAAAAAAFcGF1c2UAAAAAAAABAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA',
        'AAAABQAAAAAAAAAAAAAACUJ1cm5FdmVudAAAAAAAAAEAAAAEYnVybgAAAAIAAAAAAAAABGZyb20AAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAA=',
        'AAAAAAAAAAAAAAAGbWludGVyAAAAAAAAAAAAAQAAA+gAAAAT',
        'AAAAAAAAAAAAAAAGcGF1c2VkAAAAAAAAAAAAAQAAAAE=',
        'AAAAAAAAAIZQZXJtYW5lbnRseSByZXRpcmUgd2F0ZXIgY3JlZGl0cyBoZWxkIGJ5IGBob2xkZXJgIGFuZCByZWNvcmQgYW4gaW1tdXRhYmxlClN0ZXdhcmRzaGlwIENlcnRpZmljYXRlIGluIHRoZSBnbG9iYWwgYHJldGlyZW1lbnRfcmVnaXN0cnlgLgAAAAAABnJldGlyZQAAAAAABQAAAAAAAAAGaG9sZGVyAAAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAC2JlbmVmaWNpYXJ5AAAAABAAAAAAAAAAB3B1cnBvc2UAAAAAEAAAAAAAAAAMbWV0YWRhdGFfdXJpAAAAEAAAAAEAAAfQAAAAFVJldGlyZW1lbnRDZXJ0aWZpY2F0ZQAAAA==',
        'AAAAAAAAAAAAAAAGc3ltYm9sAAAAAAAAAAAAAQAAABA=',
        'AAAAAAAAAAAAAAAHYXBwcm92ZQAAAAAEAAAAAAAAAARmcm9tAAAAEwAAAAAAAAAHc3BlbmRlcgAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAEWxpdmVfdW50aWxfbGVkZ2VyAAAAAAAABAAAAAA=',
        'AAAAAAAAAAAAAAAHYmFsYW5jZQAAAAABAAAAAAAAAAJpZAAAAAAAEwAAAAEAAAAL',
        'AAAAAAAAAAAAAAAHdW5wYXVzZQAAAAABAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA',
        'AAAAAAAAAAAAAAAHdXBncmFkZQAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAADW5ld193YXNtX2hhc2gAAAAAAAPuAAAAIAAAAAA=',
        'AAAABQAAAAAAAAAAAAAAC1BhdXNlZEV2ZW50AAAAAAEAAAAGcGF1c2VkAAAAAAACAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAAAAAAAAAAAAZwYXVzZWQAAAAAAAEAAAAAAAAAAg==',
        'AAAABQAAAAAAAAAAAAAAC1JldGlyZUV2ZW50AAAAAAEAAAAGcmV0aXJlAAAAAAAHAAAAAAAAAAZob2xkZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAAtiZW5lZmljaWFyeQAAAAAQAAAAAAAAAAAAAAAHcHVycG9zZQAAAAAQAAAAAAAAAAAAAAAMbWV0YWRhdGFfdXJpAAAAEAAAAAAAAAAAAAAAEWNlcnRpZmljYXRlX2luZGV4AAAAAAAABgAAAAAAAAAAAAAAEnJlZ2lzdHJ5X3JlY29yZF9pZAAAAAAD6AAAAAYAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAAIZGVjaW1hbHMAAAAAAAAAAQAAAAQ=',
        'AAAAAAAAAAAAAAAIbWV0YWRhdGEAAAAAAAAAAQAAB9AAAAAOQ3JlZGl0TWV0YWRhdGEAAA==',
        'AAAAAAAAAAAAAAAIdHJhbnNmZXIAAAADAAAAAAAAAARmcm9tAAAAEwAAAAAAAAACdG8AAAAAABQAAAAAAAAABmFtb3VudAAAAAAACwAAAAA=',
        'AAAABQAAAAAAAAAAAAAADEFwcHJvdmVFdmVudAAAAAEAAAAHYXBwcm92ZQAAAAAEAAAAAAAAAARmcm9tAAAAEwAAAAEAAAAAAAAAB3NwZW5kZXIAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAEWxpdmVfdW50aWxfbGVkZ2VyAAAAAAAABAAAAAAAAAAC',
        'AAAAAAAAAAAAAAAJYWxsb3dhbmNlAAAAAAAAAgAAAAAAAAAEZnJvbQAAABMAAAAAAAAAB3NwZW5kZXIAAAAAEwAAAAEAAAAL',
        'AAAAAAAAAAAAAAAJYnVybl9mcm9tAAAAAAAAAwAAAAAAAAAHc3BlbmRlcgAAAAATAAAAAAAAAARmcm9tAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAA==',
        'AAAABQAAAAAAAAAAAAAADVRyYW5zZmVyRXZlbnQAAAAAAAABAAAACHRyYW5zZmVyAAAAAwAAAAAAAAAEZnJvbQAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAA',
        'AAAAAQAAAAAAAAAAAAAADkNyZWRpdE1ldGFkYXRhAAAAAAAFAAAAJ0h5ZHJvQkFTSU5TIHdhdGVyc2hlZCBiYXNpbiBpZGVudGlmaWVyLgAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAADWlzc3VhbmNlX2RhdGUAAAAAAAAGAAAAJVdSSSBWV0JBIHYyLjAgbWV0aG9kb2xvZ3kgaWRlbnRpZmllci4AAAAAAAAObWV0aG9kb2xvZ3lfaWQAAAAAABAAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAI0lzc3VhbmNlIHZpbnRhZ2UgeWVhciAoZS5nLiwgMjAyNikuAAAAAAx2aW50YWdlX3llYXIAAAAE',
        'AAAAAAAAAFRJbml0aWFsaXplIHRoZSBTRVAtNDEgV2F0ZXIgQmVuZWZpdCBDcmVkaXQgdG9rZW4gZm9yIGEgcmVnaXN0ZXJlZCB3YXRlcnNoZWQgcHJvamVjdC4AAAAKaW5pdGlhbGl6ZQAAAAAACAAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAGc3ltYm9sAAAAAAAQAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAADm1ldGhvZG9sb2d5X2lkAAAAAAAQAAAAAAAAAAx2aW50YWdlX3llYXIAAAAEAAAAAAAAAAptYXhfc3VwcGx5AAAAAAALAAAAAA==',
        'AAAAAAAAAAAAAAAKbWF4X3N1cHBseQAAAAAAAAAAAAEAAAAL',
        'AAAAAAAAAAAAAAAKc2V0X21pbnRlcgAAAAAAAgAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAZtaW50ZXIAAAAAABMAAAAA',
        'AAAAAAAAAAAAAAALZXZlcl9taW50ZWQAAAAAAAAAAAEAAAAL',
        'AAAAAAAAAAAAAAAMYWNjZXB0X2FkbWluAAAAAQAAAAAAAAAJbmV3X2FkbWluAAAAAAAAEwAAAAA=',
        'AAAAAAAAAAAAAAAMdG90YWxfYnVybmVkAAAAAAAAAAEAAAAL',
        'AAAAAAAAAAAAAAAMdG90YWxfc3VwcGx5AAAAAAAAAAEAAAAL',
        'AAAAAAAAAF1NaW50IHZlcmlmaWVkIHdhdGVyIGJlbmVmaXQgY3JlZGl0cyBiYWNrZWQgYnkgYW4gTVJWIGF0dGVzdGF0aW9uIGNsYWltIGFuZCBJUEZTIGV2aWRlbmNlIENJRC4AAAAAAAANbWludF92ZXJpZmllZAAAAAAAAAUAAAAAAAAABm1pbnRlcgAAAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAIY2xhaW1faWQAAAAGAAAAAAAAAAxldmlkZW5jZV9jaWQAAAAQAAAAAA==',
        'AAAAAAAAAAAAAAANcHJvcG9zZV9hZG1pbgAAAAAAAAMAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAJbmV3X2FkbWluAAAAAAAAEwAAAAAAAAAKZGVsYXlfc2VjcwAAAAAABgAAAAA=',
        'AAAAAAAAAAAAAAANdG90YWxfcmV0aXJlZAAAAAAAAAAAAAABAAAACw==',
        'AAAAAAAAAAAAAAANdHJhbnNmZXJfZnJvbQAAAAAAAAQAAAAAAAAAB3NwZW5kZXIAAAAAEwAAAAAAAAAEZnJvbQAAABMAAAAAAAAAAnRvAAAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAA',
        'AAAABQAAAAAAAAAAAAAAEU1pbnRWZXJpZmllZEV2ZW50AAAAAAAAAQAAAARtaW50AAAABAAAAAAAAAACdG8AAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAAhjbGFpbV9pZAAAAAYAAAAAAAAAAAAAAAxldmlkZW5jZV9jaWQAAAAQAAAAAAAAAAI=',
        'AAAAAAAAAAAAAAAOc2V0X21heF9zdXBwbHkAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAADbWF4AAAAAAsAAAAA',
        'AAAABQAAAAAAAAAAAAAAEkFkbWluUHJvcG9zZWRFdmVudAAAAAAAAQAAAA5hZG1pbl9wcm9wb3NlZAAAAAAAAwAAAAAAAAANY3VycmVudF9hZG1pbgAAAAAAABMAAAABAAAAAAAAAAluZXdfYWRtaW4AAAAAAAATAAAAAAAAAAAAAAAMYWN0aXZlX2FmdGVyAAAABgAAAAAAAAAC',
        'AAAAAAAAAAAAAAAPZ2V0X2NlcnRpZmljYXRlAAAAAAEAAAAAAAAABWluZGV4AAAAAAAABgAAAAEAAAPoAAAH0AAAABVSZXRpcmVtZW50Q2VydGlmaWNhdGUAAAA=',
        'AAAAAQAAAAAAAAAAAAAAFVJldGlyZW1lbnRDZXJ0aWZpY2F0ZQAAAAAAAAoAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAALYmVuZWZpY2lhcnkAAAAAEAAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAADG1ldGFkYXRhX3VyaQAAABAAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAAdwdXJwb3NlAAAAABAAAAAAAAAAEnJlZ2lzdHJ5X3JlY29yZF9pZAAAAAAD6AAAAAYAAAAAAAAAB3JldGlyZWUAAAAAEwAAAAAAAAAJdGltZXN0YW1wAAAAAAAABgAAAAAAAAAMdmludGFnZV95ZWFyAAAABA==',
        'AAAAAAAAAAAAAAARY2VydGlmaWNhdGVfY291bnQAAAAAAAAAAAAAAQAAAAY=',
        'AAAABQAAAAAAAAAAAAAAFUFkbWluVHJhbnNmZXJyZWRFdmVudAAAAAAAAAEAAAARYWRtaW5fdHJhbnNmZXJyZWQAAAAAAAACAAAAAAAAAAlvbGRfYWRtaW4AAAAAAAATAAAAAQAAAAAAAAAJbmV3X2FkbWluAAAAAAAAEwAAAAAAAAAC',
        'AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAARY29udHJhY3RfdXBncmFkZWQAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAASc2V0X3BhdXNlX2d1YXJkaWFuAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAACGd1YXJkaWFuAAAAEwAAAAA=',
        'AAAAAAAAAAAAAAAUc2V0X3JlcXVpcmVfcmVnaXN0cnkAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAB3JlcXVpcmUAAAAAAQAAAAA=',
        'AAAAAAAAAAAAAAAVY2FuY2VsX2FkbWluX3Byb3Bvc2FsAAAAAAAAAQAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAA==',
        'AAAAAAAAAAAAAAAXc2V0X3JldGlyZW1lbnRfcmVnaXN0cnkAAAAAAgAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAhyZWdpc3RyeQAAABMAAAAA',
      ]),
      options,
    );
  }

  static deploy<T = Client>(
    options: MethodOptions &
      Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string } & (
        | { wasmHash: Uint8Array | string; format?: 'hex' | 'base64'; externalRef?: never }
        | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never }
      ),
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options);
  }
  public readonly fromJson = {
    burn: this.txFromJson<void>,
    name: this.txFromJson<string>,
    admin: this.txFromJson<string>,
    pause: this.txFromJson<void>,
    minter: this.txFromJson<string | null>,
    paused: this.txFromJson<boolean>,
    retire: this.txFromJson<RetirementCertificate>,
    symbol: this.txFromJson<string>,
    approve: this.txFromJson<void>,
    balance: this.txFromJson<bigint>,
    unpause: this.txFromJson<void>,
    upgrade: this.txFromJson<void>,
    decimals: this.txFromJson<number>,
    metadata: this.txFromJson<CreditMetadata>,
    transfer: this.txFromJson<void>,
    allowance: this.txFromJson<bigint>,
    burn_from: this.txFromJson<void>,
    initialize: this.txFromJson<void>,
    max_supply: this.txFromJson<bigint>,
    set_minter: this.txFromJson<void>,
    ever_minted: this.txFromJson<bigint>,
    accept_admin: this.txFromJson<void>,
    total_burned: this.txFromJson<bigint>,
    total_supply: this.txFromJson<bigint>,
    mint_verified: this.txFromJson<void>,
    propose_admin: this.txFromJson<void>,
    total_retired: this.txFromJson<bigint>,
    transfer_from: this.txFromJson<void>,
    set_max_supply: this.txFromJson<void>,
    get_certificate: this.txFromJson<RetirementCertificate | null>,
    certificate_count: this.txFromJson<bigint>,
    set_pause_guardian: this.txFromJson<void>,
    set_require_registry: this.txFromJson<void>,
    cancel_admin_proposal: this.txFromJson<void>,
    set_retirement_registry: this.txFromJson<void>,
  };

  /** @deprecated Use fromJson instead. */
  public readonly fromJSON = this.fromJson;

  /**
   * Parse a raw contract event (topics + data) into a typed {@link ContractEvent}.
   */
  parseEvent(topics: xdr.ScVal[] | string[], data: xdr.ScVal | string): ContractEvent | undefined {
    return this.spec.parseEvent(topics, data) as ContractEvent | undefined;
  }
  /**
   * Build a topics filter row for the "BurnEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  burnEventEventFilter(topicValues?: { from?: string | Address }): string[] {
    return this.spec.eventTopicFilter('BurnEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "PausedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  pausedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('PausedEvent');
  }
  /**
   * Build a topics filter row for the "RetireEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  retireEventEventFilter(topicValues?: { holder?: string | Address }): string[] {
    return this.spec.eventTopicFilter('RetireEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ApproveEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  approveEventEventFilter(topicValues?: {
    from?: string | Address;
    spender?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('ApproveEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "TransferEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  transferEventEventFilter(topicValues?: {
    from?: string | Address;
    to?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('TransferEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "MintVerifiedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  mintVerifiedEventEventFilter(topicValues?: { to?: string | Address }): string[] {
    return this.spec.eventTopicFilter('MintVerifiedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "AdminProposedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  adminProposedEventEventFilter(topicValues?: { current_admin?: string | Address }): string[] {
    return this.spec.eventTopicFilter('AdminProposedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "AdminTransferredEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  adminTransferredEventEventFilter(topicValues?: { old_admin?: string | Address }): string[] {
    return this.spec.eventTopicFilter('AdminTransferredEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ContractUpgradedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contractUpgradedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('ContractUpgradedEvent');
  }
}
