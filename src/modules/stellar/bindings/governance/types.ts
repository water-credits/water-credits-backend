import { Address, xdr } from '@stellar/stellar-sdk';

/**
 * Struct: Proposal
 */
export interface Proposal {
  action_results: Array<boolean>;
  actions: Array<GovernanceAction>;
  allow_partial_execution: boolean;
  created_at: bigint;
  description: string;
  eligible_voters: number;
  id: bigint;
  proposer: string;
  status: ProposalStatus;
  timelock_ends_at: bigint;
  title: string;
  votes_against: number;
  votes_for: number;
  voting_ends_at: bigint;
}

/**
 * Event: VoteCastEvent
 */
export interface VoteCastEventEvent {
  name: 'VoteCastEvent';
  data: {
    proposal_id: bigint;
    voter: string;
    support?: boolean;
  };
}

/**
 * Enum: ProposalStatus
 */
export enum ProposalStatus {
  /**
   * Enum Case: Active
   */
  Active = 0,
  /**
   * Enum Case: Approved
   */
  Approved = 1,
  /**
   * Enum Case: Rejected
   */
  Rejected = 2,
  /**
   * Enum Case: Executed
   */
  Executed = 3,
  /**
   * Enum Case: Cancelled
   */
  Cancelled = 4,
}

/**
 * Enum: ProtocolAction
 */
export enum ProtocolAction {
  /**
   * Enum Case: None
   */
  None = 0,
  /**
   * Enum Case: EmergencyPause
   */
  EmergencyPause = 1,
  /**
   * Enum Case: EmergencyUnpause
   */
  EmergencyUnpause = 2,
}

/**
 * Struct: GovernanceAction
 */
export interface GovernanceAction {
  args: Array<any>;
  function: string;
  protocol_action: ProtocolAction;
  target: string;
}

/**
 * Struct: GovernanceConfig
 */
export interface GovernanceConfig {
  approval_threshold_bps: number;
  quorum_bps: number;
  timelock_secs: bigint;
  voting_period_secs: bigint;
}

/**
 * Event: MemberChangedEvent
 */
export interface MemberChangedEventEvent {
  name: 'MemberChangedEvent';
  data: {
    member: string;
    added?: boolean;
  };
}

/**
 * Event: ProposalCreatedEvent
 */
export interface ProposalCreatedEventEvent {
  name: 'ProposalCreatedEvent';
  data: {
    proposal_id: bigint;
    proposer: string;
    title?: string;
    voting_ends_at?: bigint;
  };
}

/**
 * Event: ContractUpgradedEvent
 */
export interface ContractUpgradedEventEvent {
  name: 'ContractUpgradedEvent';
  data: {
    admin?: string;
    new_wasm_hash?: Uint8Array;
  };
}

/**
 * Event: ProposalExecutedEvent
 */
export interface ProposalExecutedEventEvent {
  name: 'ProposalExecutedEvent';
  data: {
    proposal_id: bigint;
    executor?: string;
    action_results?: Array<boolean>;
  };
}

/**
 * Event: ProposalCancelledEvent
 */
export interface ProposalCancelledEventEvent {
  name: 'ProposalCancelledEvent';
  data: {
    proposal_id: bigint;
  };
}
export type ContractEvent =
  | VoteCastEventEvent
  | MemberChangedEventEvent
  | ProposalCreatedEventEvent
  | ContractUpgradedEventEvent
  | ProposalExecutedEventEvent
  | ProposalCancelledEventEvent;
