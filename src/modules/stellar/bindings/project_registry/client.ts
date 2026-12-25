import { ProjectInfo, ContractEvent } from './types';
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
  admin(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  upgrade(
    args: { admin: string | Address; new_wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Initialize the unified Project Registry & SEP-41 Credit Token Factory.
   */
  initialize(
    args: {
      admin: string | Address;
      credit_token_wasm_hash: Uint8Array;
      mrv_oracle: string | Address;
      retirement_registry: string | Address;
      pause_guardian: string | Address | null;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  mrv_oracle(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  get_project(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<ProjectInfo | null>>;
  update_owner(
    args: { caller: string | Address; project_id: Uint8Array; new_owner: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  list_projects(
    args: { offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<ProjectInfo>>>;
  project_count(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  update_status(
    args: { admin: string | Address; project_id: Uint8Array; new_status: string },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  set_mrv_oracle(
    args: { admin: string | Address; mrv_oracle: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Register a new watershed restoration/efficiency project and atomically deploy
   * and wire its dedicated SEP-41 `credit_token` contract.
   */
  register_project(
    args: {
      admin: string | Address;
      name: string;
      token_symbol: string;
      hydrobasins_id: string;
      latitude: bigint;
      longitude: bigint;
      methodology_id: string;
      baseline_spec_cid: string;
      owner: string | Address;
      area_hectares: bigint;
      vintage_year: number;
      annual_cap_m3: bigint;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<ProjectInfo>>;
  update_annual_cap(
    args: { admin: string | Address; project_id: Uint8Array; new_cap_m3: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  retirement_registry(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  list_projects_by_basin(
    args: { hydrobasins_id: string; offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<ProjectInfo>>>;
  set_credit_token_wasm_hash(
    args: { admin: string | Address; wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        'AAAAAAAAAAAAAAAFYWRtaW4AAAAAAAAAAAAAAQAAABM=',
        'AAAAAAAAAAAAAAAHdXBncmFkZQAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAADW5ld193YXNtX2hhc2gAAAAAAAPuAAAAIAAAAAA=',
        'AAAAAAAAAEZJbml0aWFsaXplIHRoZSB1bmlmaWVkIFByb2plY3QgUmVnaXN0cnkgJiBTRVAtNDEgQ3JlZGl0IFRva2VuIEZhY3RvcnkuAAAAAAAKaW5pdGlhbGl6ZQAAAAAABQAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAABZjcmVkaXRfdG9rZW5fd2FzbV9oYXNoAAAAAAPuAAAAIAAAAAAAAAAKbXJ2X29yYWNsZQAAAAAAEwAAAAAAAAATcmV0aXJlbWVudF9yZWdpc3RyeQAAAAATAAAAAAAAAA5wYXVzZV9ndWFyZGlhbgAAAAAD6AAAABMAAAAA',
        'AAAAAAAAAAAAAAAKbXJ2X29yYWNsZQAAAAAAAAAAAAEAAAAT',
        'AAAAAAAAAAAAAAALZ2V0X3Byb2plY3QAAAAAAQAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAD6AAAB9AAAAALUHJvamVjdEluZm8A',
        'AAAAAAAAAAAAAAAMdXBkYXRlX293bmVyAAAAAwAAAAAAAAAGY2FsbGVyAAAAAAATAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAJbmV3X293bmVyAAAAAAAAEwAAAAA=',
        'AAAAAAAAAAAAAAANbGlzdF9wcm9qZWN0cwAAAAAAAAIAAAAAAAAABm9mZnNldAAAAAAABgAAAAAAAAAFbGltaXQAAAAAAAAEAAAAAQAAA+oAAAfQAAAAC1Byb2plY3RJbmZvAA==',
        'AAAAAAAAAAAAAAANcHJvamVjdF9jb3VudAAAAAAAAAAAAAABAAAABg==',
        'AAAAAAAAAAAAAAANdXBkYXRlX3N0YXR1cwAAAAAAAAMAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAACm5ld19zdGF0dXMAAAAAABAAAAAA',
        'AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAARY29udHJhY3RfdXBncmFkZWQAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAAOc2V0X21ydl9vcmFjbGUAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAKbXJ2X29yYWNsZQAAAAAAEwAAAAA=',
        'AAAABQAAAAAAAAAAAAAAFlByb2plY3RDYXBVcGRhdGVkRXZlbnQAAAAAAAEAAAATcHJvamVjdF9jYXBfdXBkYXRlZAAAAAACAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAAAAAAEW5ld19hbm51YWxfY2FwX20zAAAAAAAACwAAAAAAAAAC',
        'AAAABQAAAAAAAAAAAAAAFlByb2plY3RSZWdpc3RlcmVkRXZlbnQAAAAAAAEAAAAScHJvamVjdF9yZWdpc3RlcmVkAAAAAAAJAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAAAAAABW93bmVyAAAAAAAAEwAAAAEAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAAAAAAAA5tZXRob2RvbG9neV9pZAAAAAAAEAAAAAAAAAAAAAAADGNyZWRpdF90b2tlbgAAABMAAAAAAAAAAAAAAAx2aW50YWdlX3llYXIAAAAEAAAAAAAAAAAAAAANYW5udWFsX2NhcF9tMwAAAAAAAAsAAAAAAAAAAAAAAA1yZWdpc3RlcmVkX2F0AAAAAAAABgAAAAAAAAAC',
        'AAAAAAAAAIRSZWdpc3RlciBhIG5ldyB3YXRlcnNoZWQgcmVzdG9yYXRpb24vZWZmaWNpZW5jeSBwcm9qZWN0IGFuZCBhdG9taWNhbGx5IGRlcGxveQphbmQgd2lyZSBpdHMgZGVkaWNhdGVkIFNFUC00MSBgY3JlZGl0X3Rva2VuYCBjb250cmFjdC4AAAAQcmVnaXN0ZXJfcHJvamVjdAAAAAwAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAEbmFtZQAAABAAAAAAAAAADHRva2VuX3N5bWJvbAAAABAAAAAAAAAADmh5ZHJvYmFzaW5zX2lkAAAAAAAQAAAAAAAAAAhsYXRpdHVkZQAAAAcAAAAAAAAACWxvbmdpdHVkZQAAAAAAAAcAAAAAAAAADm1ldGhvZG9sb2d5X2lkAAAAAAAQAAAAAAAAABFiYXNlbGluZV9zcGVjX2NpZAAAAAAAABAAAAAAAAAABW93bmVyAAAAAAAAEwAAAAAAAAANYXJlYV9oZWN0YXJlcwAAAAAAAAYAAAAAAAAADHZpbnRhZ2VfeWVhcgAAAAQAAAAAAAAADWFubnVhbF9jYXBfbTMAAAAAAAALAAAAAQAAB9AAAAALUHJvamVjdEluZm8A',
        'AAAABQAAAAAAAAAAAAAAGFByb2plY3RPd25lckNoYW5nZWRFdmVudAAAAAEAAAAVcHJvamVjdF9vd25lcl9jaGFuZ2VkAAAAAAAAAwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAlvbGRfb3duZXIAAAAAAAATAAAAAAAAAAAAAAAJbmV3X293bmVyAAAAAAAAEwAAAAAAAAAC',
        'AAAAAAAAAAAAAAARdXBkYXRlX2FubnVhbF9jYXAAAAAAAAADAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAApuZXdfY2FwX20zAAAAAAALAAAAAA==',
        'AAAABQAAAAAAAAAAAAAAGVByb2plY3RTdGF0dXNDaGFuZ2VkRXZlbnQAAAAAAAABAAAAFnByb2plY3Rfc3RhdHVzX2NoYW5nZWQAAAAAAAMAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAKb2xkX3N0YXR1cwAAAAAAEAAAAAAAAAAAAAAACm5ld19zdGF0dXMAAAAAABAAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAATcmV0aXJlbWVudF9yZWdpc3RyeQAAAAAAAAAAAQAAABM=',
        'AAAAAAAAAAAAAAAWbGlzdF9wcm9qZWN0c19ieV9iYXNpbgAAAAAAAwAAAAAAAAAOaHlkcm9iYXNpbnNfaWQAAAAAABAAAAAAAAAABm9mZnNldAAAAAAABgAAAAAAAAAFbGltaXQAAAAAAAAEAAAAAQAAA+oAAAfQAAAAC1Byb2plY3RJbmZvAA==',
        'AAAAAAAAAAAAAAAac2V0X2NyZWRpdF90b2tlbl93YXNtX2hhc2gAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAJd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAA',
        'AAAAAQAAAJZTaGFyZWQgb24tY2hhaW4gcHJvamVjdCBtZXRhZGF0YSByZXR1cm5lZCBieSBgcHJvamVjdF9yZWdpc3RyeWAgYW5kIGNvbnN1bWVkCmRpcmVjdGx5IGJ5IGBtcnZfb3JhY2xlYCBzbyBwcm9qZWN0IHN0YXRlIG5ldmVyIGRyaWZ0cyBiZXR3ZWVuIGNvbnRyYWN0cy4AAAAAAAAAAAALUHJvamVjdEluZm8AAAAADgAAAE5NYXhpbXVtIG1pbnRhYmxlIGNyZWRpdHMgKGluIDctZGVjaW1hbCBzdHJvb3BzLCAxMF43ID0gMSBtwrMpIHBlciB2aW50YWdlL2NhcC4AAAAAAA1hbm51YWxfY2FwX20zAAAAAAAACwAAAAAAAAANYXJlYV9oZWN0YXJlcwAAAAAAAAYAAABNSVBGUyBDSUQgb2YgdGhlIHZlcmlmaWVkIHByZS1wcm9qZWN0IGJhc2VsaW5lICYgY291bnRlcmZhY3R1YWwgc3BlY2lmaWNhdGlvbi4AAAAAAAARYmFzZWxpbmVfc3BlY19jaWQAAAAAAAAQAAAAAAAAAAxjcmVkaXRfdG9rZW4AAAATAAAAQUh5ZHJvQkFTSU5TIHdhdGVyc2hlZCBiYXNpbiBpZGVudGlmaWVyIChlLmcuLCAiSEIwNi0xMDYwMDAwMDEwIikuAAAAAAAADmh5ZHJvYmFzaW5zX2lkAAAAAAAQAAAAAAAAAAJpZAAAAAAD7gAAACAAAAApTGF0aXR1ZGUgaW4gbWljcm9kZWdyZWVzIChXR1M4NCDDlyAxMF42KS4AAAAAAAAIbGF0aXR1ZGUAAAAHAAAAKkxvbmdpdHVkZSBpbiBtaWNyb2RlZ3JlZXMgKFdHUzg0IMOXIDEwXjYpLgAAAAAACWxvbmdpdHVkZQAAAAAAAAcAAABFQXBwcm92ZWQgVldCQSB2Mi4wIG1ldGhvZG9sb2d5IGlkZW50aWZpZXIgKGUuZy4sICJWV0JBLTIuMC1XRVRMQU5EIikuAAAAAAAADm1ldGhvZG9sb2d5X2lkAAAAAAAQAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAFb3duZXIAAAAAAAATAAAAAAAAAA1yZWdpc3RlcmVkX2F0AAAAAAAABgAAAAAAAAAGc3RhdHVzAAAAAAAQAAAAAAAAAAx2aW50YWdlX3llYXIAAAAE',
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
    admin: this.txFromJson<string>,
    upgrade: this.txFromJson<void>,
    initialize: this.txFromJson<void>,
    mrv_oracle: this.txFromJson<string>,
    get_project: this.txFromJson<ProjectInfo | null>,
    update_owner: this.txFromJson<void>,
    list_projects: this.txFromJson<Array<ProjectInfo>>,
    project_count: this.txFromJson<bigint>,
    update_status: this.txFromJson<void>,
    set_mrv_oracle: this.txFromJson<void>,
    register_project: this.txFromJson<ProjectInfo>,
    update_annual_cap: this.txFromJson<void>,
    retirement_registry: this.txFromJson<string>,
    list_projects_by_basin: this.txFromJson<Array<ProjectInfo>>,
    set_credit_token_wasm_hash: this.txFromJson<void>,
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
   * Build a topics filter row for the "ContractUpgradedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contractUpgradedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('ContractUpgradedEvent');
  }
  /**
   * Build a topics filter row for the "ProjectCapUpdatedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  projectCapUpdatedEventEventFilter(topicValues?: { project_id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter('ProjectCapUpdatedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ProjectRegisteredEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  projectRegisteredEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    owner?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('ProjectRegisteredEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ProjectOwnerChangedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  projectOwnerChangedEventEventFilter(topicValues?: { project_id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter('ProjectOwnerChangedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ProjectStatusChangedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  projectStatusChangedEventEventFilter(topicValues?: { project_id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter('ProjectStatusChangedEvent', topicValues);
  }
}
