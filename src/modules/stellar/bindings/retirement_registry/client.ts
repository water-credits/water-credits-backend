import { RetirementRecord, ContractEvent } from './types';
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
  upgrade(
    args: { admin: string | Address; new_wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  registrar(options?: MethodOptions): Promise<AssembledTransaction<string | null>>;
  get_record(
    args: { id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<RetirementRecord | null>>;
  /**
   * Initialize the global anti-double-counting retirement ledger.
   */
  initialize(
    args: { admin: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  record_count(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * Set the `project_registry` contract as registrar so newly deployed SEP-41
   * `credit_token` instances can be atomically authorized during project registration.
   */
  set_registrar(
    args: { admin: string | Address; registrar: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  total_retired(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  /**
   * Append an immutable retirement record. Callable only by an authorized `credit_token`
   * contract (invoked atomically from `credit_token::retire`) or admin.
   */
  record_retirement(
    args: {
      caller: string | Address;
      retiree: string | Address;
      beneficiary: string;
      project_id: Uint8Array;
      hydrobasins_id: string;
      vintage_year: number;
      amount: bigint;
      purpose: string;
      metadata_uri: string;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  basin_total_retired(
    args: { hydrobasins_id: string },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  is_authorized_caller(
    args: { caller: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<boolean>>;
  project_total_retired(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  /**
   * Authorize or revoke a credit token contract. Callable by admin or registrar.
   */
  set_authorized_caller(
    args: { caller_auth: string | Address; token_contract: string | Address; authorized: boolean },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_retirements_by_basin(
    args: { hydrobasins_id: string; offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<RetirementRecord>>>;
  get_retirements_by_project(
    args: { project_id: Uint8Array; offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<RetirementRecord>>>;
  get_retirements_by_retiree(
    args: { retiree: string | Address; offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<RetirementRecord>>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        'AAAAAQAAAAAAAAAAAAAAEFJldGlyZW1lbnRSZWNvcmQAAAALAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAC2JlbmVmaWNpYXJ5AAAAABAAAAAAAAAADGNyZWRpdF90b2tlbgAAABMAAAAAAAAADmh5ZHJvYmFzaW5zX2lkAAAAAAAQAAAAAAAAAAJpZAAAAAAABgAAAAAAAAAMbWV0YWRhdGFfdXJpAAAAEAAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAAB3B1cnBvc2UAAAAAEAAAAAAAAAAHcmV0aXJlZQAAAAATAAAAAAAAAAl0aW1lc3RhbXAAAAAAAAAGAAAAAAAAAAx2aW50YWdlX3llYXIAAAAE',
        'AAAAAAAAAAAAAAAHdXBncmFkZQAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAADW5ld193YXNtX2hhc2gAAAAAAAPuAAAAIAAAAAA=',
        'AAAAAAAAAAAAAAAJcmVnaXN0cmFyAAAAAAAAAAAAAAEAAAPoAAAAEw==',
        'AAAAAAAAAAAAAAAKZ2V0X3JlY29yZAAAAAAAAQAAAAAAAAACaWQAAAAAAAYAAAABAAAD6AAAB9AAAAAQUmV0aXJlbWVudFJlY29yZA==',
        'AAAAAAAAAD1Jbml0aWFsaXplIHRoZSBnbG9iYWwgYW50aS1kb3VibGUtY291bnRpbmcgcmV0aXJlbWVudCBsZWRnZXIuAAAAAAAACmluaXRpYWxpemUAAAAAAAEAAAAAAAAABWFkbWluAAAAAAAAEwAAAAA=',
        'AAAABQAAAAAAAAAAAAAAFUNhbGxlckF1dGhvcml6ZWRFdmVudAAAAAAAAAEAAAARY2FsbGVyX2F1dGhvcml6ZWQAAAAAAAACAAAAAAAAAAZjYWxsZXIAAAAAABMAAAABAAAAAAAAAAphdXRob3JpemVkAAAAAAABAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAARY29udHJhY3RfdXBncmFkZWQAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAAMcmVjb3JkX2NvdW50AAAAAAAAAAEAAAAG',
        'AAAABQAAAAAAAAAAAAAAF1JldGlyZW1lbnRSZWNvcmRlZEV2ZW50AAAAAAEAAAATcmV0aXJlbWVudF9yZWNvcmRlZAAAAAALAAAAAAAAAAdyZXRpcmVlAAAAABMAAAABAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAAAAAACXJlY29yZF9pZAAAAAAAAAYAAAAAAAAAAAAAAAtiZW5lZmljaWFyeQAAAAAQAAAAAAAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAAAAAAAAx2aW50YWdlX3llYXIAAAAEAAAAAAAAAAAAAAAMY3JlZGl0X3Rva2VuAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAB3B1cnBvc2UAAAAAEAAAAAAAAAAAAAAADG1ldGFkYXRhX3VyaQAAABAAAAAAAAAAAAAAAAl0aW1lc3RhbXAAAAAAAAAGAAAAAAAAAAI=',
        'AAAAAAAAAJxTZXQgdGhlIGBwcm9qZWN0X3JlZ2lzdHJ5YCBjb250cmFjdCBhcyByZWdpc3RyYXIgc28gbmV3bHkgZGVwbG95ZWQgU0VQLTQxCmBjcmVkaXRfdG9rZW5gIGluc3RhbmNlcyBjYW4gYmUgYXRvbWljYWxseSBhdXRob3JpemVkIGR1cmluZyBwcm9qZWN0IHJlZ2lzdHJhdGlvbi4AAAANc2V0X3JlZ2lzdHJhcgAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAJcmVnaXN0cmFyAAAAAAAAEwAAAAA=',
        'AAAAAAAAAAAAAAANdG90YWxfcmV0aXJlZAAAAAAAAAAAAAABAAAACw==',
        'AAAAAAAAAJhBcHBlbmQgYW4gaW1tdXRhYmxlIHJldGlyZW1lbnQgcmVjb3JkLiBDYWxsYWJsZSBvbmx5IGJ5IGFuIGF1dGhvcml6ZWQgYGNyZWRpdF90b2tlbmAKY29udHJhY3QgKGludm9rZWQgYXRvbWljYWxseSBmcm9tIGBjcmVkaXRfdG9rZW46OnJldGlyZWApIG9yIGFkbWluLgAAABFyZWNvcmRfcmV0aXJlbWVudAAAAAAAAAkAAAAAAAAABmNhbGxlcgAAAAAAEwAAAAAAAAAHcmV0aXJlZQAAAAATAAAAAAAAAAtiZW5lZmljaWFyeQAAAAAQAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAADHZpbnRhZ2VfeWVhcgAAAAQAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAHcHVycG9zZQAAAAAQAAAAAAAAAAxtZXRhZGF0YV91cmkAAAAQAAAAAQAAAAY=',
        'AAAAAAAAAAAAAAATYmFzaW5fdG90YWxfcmV0aXJlZAAAAAABAAAAAAAAAA5oeWRyb2Jhc2luc19pZAAAAAAAEAAAAAEAAAAL',
        'AAAAAAAAAAAAAAAUaXNfYXV0aG9yaXplZF9jYWxsZXIAAAABAAAAAAAAAAZjYWxsZXIAAAAAABMAAAABAAAAAQ==',
        'AAAAAAAAAAAAAAAVcHJvamVjdF90b3RhbF9yZXRpcmVkAAAAAAAAAQAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAACw==',
        'AAAAAAAAAExBdXRob3JpemUgb3IgcmV2b2tlIGEgY3JlZGl0IHRva2VuIGNvbnRyYWN0LiBDYWxsYWJsZSBieSBhZG1pbiBvciByZWdpc3RyYXIuAAAAFXNldF9hdXRob3JpemVkX2NhbGxlcgAAAAAAAAMAAAAAAAAAC2NhbGxlcl9hdXRoAAAAABMAAAAAAAAADnRva2VuX2NvbnRyYWN0AAAAAAATAAAAAAAAAAphdXRob3JpemVkAAAAAAABAAAAAA==',
        'AAAAAAAAAAAAAAAYZ2V0X3JldGlyZW1lbnRzX2J5X2Jhc2luAAAAAwAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAABm9mZnNldAAAAAAABgAAAAAAAAAFbGltaXQAAAAAAAAEAAAAAQAAA+oAAAfQAAAAEFJldGlyZW1lbnRSZWNvcmQ=',
        'AAAAAAAAAAAAAAAaZ2V0X3JldGlyZW1lbnRzX2J5X3Byb2plY3QAAAAAAAMAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAAZvZmZzZXQAAAAAAAYAAAAAAAAABWxpbWl0AAAAAAAABAAAAAEAAAPqAAAH0AAAABBSZXRpcmVtZW50UmVjb3Jk',
        'AAAAAAAAAAAAAAAaZ2V0X3JldGlyZW1lbnRzX2J5X3JldGlyZWUAAAAAAAMAAAAAAAAAB3JldGlyZWUAAAAAEwAAAAAAAAAGb2Zmc2V0AAAAAAAGAAAAAAAAAAVsaW1pdAAAAAAAAAQAAAABAAAD6gAAB9AAAAAQUmV0aXJlbWVudFJlY29yZA==',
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
    upgrade: this.txFromJson<void>,
    registrar: this.txFromJson<string | null>,
    get_record: this.txFromJson<RetirementRecord | null>,
    initialize: this.txFromJson<void>,
    record_count: this.txFromJson<bigint>,
    set_registrar: this.txFromJson<void>,
    total_retired: this.txFromJson<bigint>,
    record_retirement: this.txFromJson<bigint>,
    basin_total_retired: this.txFromJson<bigint>,
    is_authorized_caller: this.txFromJson<boolean>,
    project_total_retired: this.txFromJson<bigint>,
    set_authorized_caller: this.txFromJson<void>,
    get_retirements_by_basin: this.txFromJson<Array<RetirementRecord>>,
    get_retirements_by_project: this.txFromJson<Array<RetirementRecord>>,
    get_retirements_by_retiree: this.txFromJson<Array<RetirementRecord>>,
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
   * Build a topics filter row for the "CallerAuthorizedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  callerAuthorizedEventEventFilter(topicValues?: { caller?: string | Address }): string[] {
    return this.spec.eventTopicFilter('CallerAuthorizedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ContractUpgradedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contractUpgradedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('ContractUpgradedEvent');
  }
  /**
   * Build a topics filter row for the "RetirementRecordedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  retirementRecordedEventEventFilter(topicValues?: {
    retiree?: string | Address;
    project_id?: Uint8Array;
  }): string[] {
    return this.spec.eventTopicFilter('RetirementRecordedEvent', topicValues);
  }
}
