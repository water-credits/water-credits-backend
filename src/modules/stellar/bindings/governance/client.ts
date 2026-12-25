import {
  ProposalStatus,
  GovernanceAction,
  GovernanceConfig,
  Proposal,
  ContractEvent,
} from './types';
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
  vote(
    args: { voter: string | Address; proposal_id: bigint; support: boolean },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<ProposalStatus>>;
  admin(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  execute(
    args: { executor: string | Address; proposal_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<boolean>>>;
  propose(
    args: {
      proposer: string | Address;
      title: string;
      description: string;
      actions: Array<GovernanceAction>;
      allow_partial_execution: boolean;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  upgrade(
    args: { admin: string | Address; new_wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  add_member(
    args: { admin: string | Address; member: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_config(options?: MethodOptions): Promise<AssembledTransaction<GovernanceConfig>>;
  /**
   * Initialize the Protocol Council Multisig & Timelock governance contract.
   */
  initialize(
    args: { admin: string | Address; members: Array<string | Address>; config: GovernanceConfig },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_members(options?: MethodOptions): Promise<AssembledTransaction<Array<string>>>;
  get_proposal(
    args: { proposal_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Proposal | null>>;
  remove_member(
    args: { admin: string | Address; member: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  update_config(
    args: { admin: string | Address; config: GovernanceConfig },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  proposal_count(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  cancel_proposal(
    args: { admin: string | Address; proposal_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  finalize_voting(
    args: { proposal_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<ProposalStatus>>;
  register_protected_contract(
    args: { admin: string | Address; contract_addr: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        'AAAAAAAAAAAAAAAEdm90ZQAAAAMAAAAAAAAABXZvdGVyAAAAAAAAEwAAAAAAAAALcHJvcG9zYWxfaWQAAAAABgAAAAAAAAAHc3VwcG9ydAAAAAABAAAAAQAAB9AAAAAOUHJvcG9zYWxTdGF0dXMAAA==',
        'AAAAAQAAAAAAAAAAAAAACFByb3Bvc2FsAAAADgAAAAAAAAAOYWN0aW9uX3Jlc3VsdHMAAAAAA+oAAAABAAAAAAAAAAdhY3Rpb25zAAAAA+oAAAfQAAAAEEdvdmVybmFuY2VBY3Rpb24AAAAAAAAAF2FsbG93X3BhcnRpYWxfZXhlY3V0aW9uAAAAAAEAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAAC2Rlc2NyaXB0aW9uAAAAABAAAAAAAAAAD2VsaWdpYmxlX3ZvdGVycwAAAAAEAAAAAAAAAAJpZAAAAAAABgAAAAAAAAAIcHJvcG9zZXIAAAATAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAOUHJvcG9zYWxTdGF0dXMAAAAAAAAAAAAQdGltZWxvY2tfZW5kc19hdAAAAAYAAAAAAAAABXRpdGxlAAAAAAAAEAAAAAAAAAANdm90ZXNfYWdhaW5zdAAAAAAAAAQAAAAAAAAACXZvdGVzX2ZvcgAAAAAAAAQAAAAAAAAADnZvdGluZ19lbmRzX2F0AAAAAAAG',
        'AAAAAAAAAAAAAAAFYWRtaW4AAAAAAAAAAAAAAQAAABM=',
        'AAAAAAAAAAAAAAAHZXhlY3V0ZQAAAAACAAAAAAAAAAhleGVjdXRvcgAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAYAAAABAAAD6gAAAAE=',
        'AAAAAAAAAAAAAAAHcHJvcG9zZQAAAAAFAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABXRpdGxlAAAAAAAAEAAAAAAAAAALZGVzY3JpcHRpb24AAAAAEAAAAAAAAAAHYWN0aW9ucwAAAAPqAAAH0AAAABBHb3Zlcm5hbmNlQWN0aW9uAAAAAAAAABdhbGxvd19wYXJ0aWFsX2V4ZWN1dGlvbgAAAAABAAAAAQAAAAY=',
        'AAAAAAAAAAAAAAAHdXBncmFkZQAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAADW5ld193YXNtX2hhc2gAAAAAAAPuAAAAIAAAAAA=',
        'AAAAAAAAAAAAAAAKYWRkX21lbWJlcgAAAAAAAgAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA',
        'AAAAAAAAAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAAEEdvdmVybmFuY2VDb25maWc=',
        'AAAAAAAAAEhJbml0aWFsaXplIHRoZSBQcm90b2NvbCBDb3VuY2lsIE11bHRpc2lnICYgVGltZWxvY2sgZ292ZXJuYW5jZSBjb250cmFjdC4AAAAKaW5pdGlhbGl6ZQAAAAAAAwAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAdtZW1iZXJzAAAAA+oAAAATAAAAAAAAAAZjb25maWcAAAAAB9AAAAAQR292ZXJuYW5jZUNvbmZpZwAAAAA=',
        'AAAABQAAAAAAAAAAAAAADVZvdGVDYXN0RXZlbnQAAAAAAAABAAAACXZvdGVfY2FzdAAAAAAAAAMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAYAAAABAAAAAAAAAAV2b3RlcgAAAAAAABMAAAABAAAAAAAAAAdzdXBwb3J0AAAAAAEAAAAAAAAAAg==',
        'AAAAAwAAAAAAAAAAAAAADlByb3Bvc2FsU3RhdHVzAAAAAAAFAAAAAAAAAAZBY3RpdmUAAAAAAAAAAAAAAAAACEFwcHJvdmVkAAAAAQAAAAAAAAAIUmVqZWN0ZWQAAAACAAAAAAAAAAhFeGVjdXRlZAAAAAMAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAQ=',
        'AAAAAwAAAAAAAAAAAAAADlByb3RvY29sQWN0aW9uAAAAAAADAAAAAAAAAAROb25lAAAAAAAAAAAAAAAORW1lcmdlbmN5UGF1c2UAAAAAAAEAAAAAAAAAEEVtZXJnZW5jeVVucGF1c2UAAAAC',
        'AAAAAAAAAAAAAAALZ2V0X21lbWJlcnMAAAAAAAAAAAEAAAPqAAAAEw==',
        'AAAAAAAAAAAAAAAMZ2V0X3Byb3Bvc2FsAAAAAQAAAAAAAAALcHJvcG9zYWxfaWQAAAAABgAAAAEAAAPoAAAH0AAAAAhQcm9wb3NhbA==',
        'AAAAAQAAAAAAAAAAAAAAEEdvdmVybmFuY2VBY3Rpb24AAAAEAAAAAAAAAARhcmdzAAAD6gAAAAAAAAAAAAAACGZ1bmN0aW9uAAAAEQAAAAAAAAAPcHJvdG9jb2xfYWN0aW9uAAAAB9AAAAAOUHJvdG9jb2xBY3Rpb24AAAAAAAAAAAAGdGFyZ2V0AAAAAAAT',
        'AAAAAQAAAAAAAAAAAAAAEEdvdmVybmFuY2VDb25maWcAAAAEAAAAAAAAABZhcHByb3ZhbF90aHJlc2hvbGRfYnBzAAAAAAAEAAAAAAAAAApxdW9ydW1fYnBzAAAAAAAEAAAAAAAAAA10aW1lbG9ja19zZWNzAAAAAAAABgAAAAAAAAASdm90aW5nX3BlcmlvZF9zZWNzAAAAAAAG',
        'AAAAAAAAAAAAAAANcmVtb3ZlX21lbWJlcgAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAA==',
        'AAAAAAAAAAAAAAANdXBkYXRlX2NvbmZpZwAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAGY29uZmlnAAAAAAfQAAAAEEdvdmVybmFuY2VDb25maWcAAAAA',
        'AAAAAAAAAAAAAAAOcHJvcG9zYWxfY291bnQAAAAAAAAAAAABAAAABg==',
        'AAAAAAAAAAAAAAAPY2FuY2VsX3Byb3Bvc2FsAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAALcHJvcG9zYWxfaWQAAAAABgAAAAA=',
        'AAAAAAAAAAAAAAAPZmluYWxpemVfdm90aW5nAAAAAAEAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAYAAAABAAAH0AAAAA5Qcm9wb3NhbFN0YXR1cwAA',
        'AAAABQAAAAAAAAAAAAAAEk1lbWJlckNoYW5nZWRFdmVudAAAAAAAAQAAAA5tZW1iZXJfY2hhbmdlZAAAAAAAAgAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAAAAAAFYWRkZWQAAAAAAAABAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAFFByb3Bvc2FsQ3JlYXRlZEV2ZW50AAAAAQAAABBwcm9wb3NhbF9jcmVhdGVkAAAABAAAAAAAAAALcHJvcG9zYWxfaWQAAAAABgAAAAEAAAAAAAAACHByb3Bvc2VyAAAAEwAAAAEAAAAAAAAABXRpdGxlAAAAAAAAEAAAAAAAAAAAAAAADnZvdGluZ19lbmRzX2F0AAAAAAAGAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAARY29udHJhY3RfdXBncmFkZWQAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAAg==',
        'AAAABQAAAAAAAAAAAAAAFVByb3Bvc2FsRXhlY3V0ZWRFdmVudAAAAAAAAAEAAAARcHJvcG9zYWxfZXhlY3V0ZWQAAAAAAAADAAAAAAAAAAtwcm9wb3NhbF9pZAAAAAAGAAAAAQAAAAAAAAAIZXhlY3V0b3IAAAATAAAAAAAAAAAAAAAOYWN0aW9uX3Jlc3VsdHMAAAAAA+oAAAABAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAFlByb3Bvc2FsQ2FuY2VsbGVkRXZlbnQAAAAAAAEAAAAScHJvcG9zYWxfY2FuY2VsbGVkAAAAAAABAAAAAAAAAAtwcm9wb3NhbF9pZAAAAAAGAAAAAQAAAAI=',
        'AAAAAAAAAAAAAAAbcmVnaXN0ZXJfcHJvdGVjdGVkX2NvbnRyYWN0AAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAANY29udHJhY3RfYWRkcgAAAAAAABMAAAAA',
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
    vote: this.txFromJson<ProposalStatus>,
    admin: this.txFromJson<string>,
    execute: this.txFromJson<Array<boolean>>,
    propose: this.txFromJson<bigint>,
    upgrade: this.txFromJson<void>,
    add_member: this.txFromJson<void>,
    get_config: this.txFromJson<GovernanceConfig>,
    initialize: this.txFromJson<void>,
    get_members: this.txFromJson<Array<string>>,
    get_proposal: this.txFromJson<Proposal | null>,
    remove_member: this.txFromJson<void>,
    update_config: this.txFromJson<void>,
    proposal_count: this.txFromJson<bigint>,
    cancel_proposal: this.txFromJson<void>,
    finalize_voting: this.txFromJson<ProposalStatus>,
    register_protected_contract: this.txFromJson<void>,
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
   * Build a topics filter row for the "VoteCastEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  voteCastEventEventFilter(topicValues?: {
    proposal_id?: bigint;
    voter?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('VoteCastEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "MemberChangedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  memberChangedEventEventFilter(topicValues?: { member?: string | Address }): string[] {
    return this.spec.eventTopicFilter('MemberChangedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ProposalCreatedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  proposalCreatedEventEventFilter(topicValues?: {
    proposal_id?: bigint;
    proposer?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('ProposalCreatedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ContractUpgradedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contractUpgradedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('ContractUpgradedEvent');
  }
  /**
   * Build a topics filter row for the "ProposalExecutedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  proposalExecutedEventEventFilter(topicValues?: { proposal_id?: bigint }): string[] {
    return this.spec.eventTopicFilter('ProposalExecutedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ProposalCancelledEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  proposalCancelledEventEventFilter(topicValues?: { proposal_id?: bigint }): string[] {
    return this.spec.eventTopicFilter('ProposalCancelledEvent', topicValues);
  }
}
