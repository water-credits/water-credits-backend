import { Address } from '@stellar/stellar-sdk';

/**
 * Struct: StakeInfo
 */
export interface StakeInfo {
  amount: bigint;
  unstake_amount: bigint;
  unstake_available_at: bigint;
}

/**
 * Enum: RoundPhase
 */
export enum RoundPhase {
  /**
   * Enum Case: Commit
   */
  Commit = 0,
  /**
   * Enum Case: Reveal
   */
  Reveal = 1,
  /**
   * Enum Case: PendingChallenge
   */
  PendingChallenge = 2,
  /**
   * Enum Case: Disputed
   */
  Disputed = 3,
  /**
   * Enum Case: Finalized
   */
  Finalized = 4,
  /**
   * Enum Case: Rejected
   */
  Rejected = 5,
}

/**
 * Struct: RoundState
 */
export interface RoundState {
  challenge_ends_at: bigint;
  dispute_challenger: string | null;
  dispute_reason_cid: string;
  methodology_hash: Uint8Array;
  opened_at: bigint;
  period_end: bigint;
  period_start: bigint;
  phase: RoundPhase;
  project_id: Uint8Array;
  proposed_additional_m3: bigint;
  proposed_evidence_cid: string;
  proposed_nitrogen_g: bigint;
  proposed_phosphorus_g: bigint;
  reveal_opened_ledger: number;
  reveals: Array<RevealedEntry>;
  round_id: bigint;
}

/**
 * Struct: OracleConfig
 */
export interface OracleConfig {
  /**
   * Duration (seconds) after consensus during which anyone can dispute a claim before minting.
   */
  challenge_window_secs: bigint;
  commit_phase_secs: bigint;
  /**
   * Maximum allowed deviation (in bps) of an individual reveal from the median for
   * informational auditing / future tightening (default 1000 = 10%).
   */
  max_deviation_bps: number;
  max_reveal_ledgers: number;
  max_slash_amount: bigint;
  max_verifiers: number;
  min_reveal_ledgers: number;
  min_slash_amount: bigint;
  /**
   * Minimum SEP-41 staking token collateral required per active verifier (0 = disabled).
   */
  min_stake: bigint;
  min_verifiers: number;
  /**
   * Slash percentage in bps for missed reveals / upheld disputes (max 5000 = 50%).
   */
  slash_pct_bps: number;
  unstake_cooldown_secs: bigint;
}

/**
 * Struct: RevealParams
 */
export interface RevealParams {
  /**
   * IPFS CIDv1 pointing to the deterministic VWBA v2.0 MRV Evidence Bundle.
   */
  evidence_cid: string;
  /**
   * Net additional volumetric water benefit in 7-decimal stroops (`10_000_000` = 1 m³).
   * Must be `>= 0`. When ecological quality gates fail off-chain, verifiers submit `0`.
   */
  net_additional_m3: bigint;
  /**
   * Verified co-benefit nitrogen load reduction in grams (non-negative metadata).
   */
  nitrogen_removed_g: bigint;
  nonce: bigint;
  /**
   * Verified co-benefit phosphorus load reduction in grams (non-negative metadata).
   */
  phosphorus_removed_g: bigint;
  /**
   * 32-byte secret salt chosen by the verifier at commit time.
   */
  salt: Uint8Array;
}

/**
 * Struct: RevealedEntry
 */
export interface RevealedEntry {
  evidence_cid: string;
  net_additional_m3: bigint;
  nitrogen_removed_g: bigint;
  phosphorus_removed_g: bigint;
  verifier: string;
}

/**
 * Struct: VerifiedClaim
 */
export interface VerifiedClaim {
  credits_minted: bigint;
  evidence_cid: string;
  finalized_at: bigint;
  methodology_hash: Uint8Array;
  nitrogen_removed_g: bigint;
  period_end: bigint;
  period_start: bigint;
  phosphorus_removed_g: bigint;
  project_id: Uint8Array;
  round_id: bigint;
  verifier_count: number;
}

/**
 * Event: RoundOpenedEvent
 */
export interface RoundOpenedEventEvent {
  name: 'RoundOpenedEvent';
  data: {
    project_id: Uint8Array;
    round_id: bigint;
    period_start?: bigint;
    period_end?: bigint;
    methodology_hash?: Uint8Array;
  };
}

/**
 * Event: ClaimRevealedEvent
 */
export interface ClaimRevealedEventEvent {
  name: 'ClaimRevealedEvent';
  data: {
    project_id: Uint8Array;
    verifier: string;
    round_id?: bigint;
    net_additional_m3?: bigint;
    evidence_cid?: string;
  };
}

/**
 * Event: RoundDisputedEvent
 */
export interface RoundDisputedEventEvent {
  name: 'RoundDisputedEvent';
  data: {
    project_id: Uint8Array;
    round_id: bigint;
    challenger?: string;
    reason_cid?: string;
  };
}

/**
 * Event: RoundRejectedEvent
 */
export interface RoundRejectedEventEvent {
  name: 'RoundRejectedEvent';
  data: {
    project_id: Uint8Array;
    round_id: bigint;
    slashed_verifiers?: number;
  };
}

/**
 * Event: ClaimCommittedEvent
 */
export interface ClaimCommittedEventEvent {
  name: 'ClaimCommittedEvent';
  data: {
    project_id: Uint8Array;
    verifier: string;
    round_id?: bigint;
    nonce?: bigint;
    commitment?: Uint8Array;
  };
}

/**
 * Event: RoundFinalizedEvent
 */
export interface RoundFinalizedEventEvent {
  name: 'RoundFinalizedEvent';
  data: {
    project_id: Uint8Array;
    round_id: bigint;
    credits_minted?: bigint;
    nitrogen_removed_g?: bigint;
    phosphorus_removed_g?: bigint;
    evidence_cid?: string;
    finalized_at?: bigint;
  };
}

/**
 * Event: VerifierStakedEvent
 */
export interface VerifierStakedEventEvent {
  name: 'VerifierStakedEvent';
  data: {
    verifier: string;
    amount?: bigint;
  };
}

/**
 * Event: OutlierDetectedEvent
 */
export interface OutlierDetectedEventEvent {
  name: 'OutlierDetectedEvent';
  data: {
    project_id: Uint8Array;
    verifier: string;
    round_id?: bigint;
    reported_m3?: bigint;
    median_m3?: bigint;
    deviation_bps?: number;
  };
}

/**
 * Event: VerifierSlashedEvent
 */
export interface VerifierSlashedEventEvent {
  name: 'VerifierSlashedEvent';
  data: {
    verifier: string;
    amount?: bigint;
    reason?: number;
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
 * Event: RoundPendingChallengeEvent
 */
export interface RoundPendingChallengeEventEvent {
  name: 'RoundPendingChallengeEvent';
  data: {
    project_id: Uint8Array;
    round_id: bigint;
    median_additional_m3?: bigint;
    evidence_cid?: string;
    challenge_ends_at?: bigint;
  };
}
export type ContractEvent =
  | RoundOpenedEventEvent
  | ClaimRevealedEventEvent
  | RoundDisputedEventEvent
  | RoundRejectedEventEvent
  | ClaimCommittedEventEvent
  | RoundFinalizedEventEvent
  | VerifierStakedEventEvent
  | OutlierDetectedEventEvent
  | VerifierSlashedEventEvent
  | ContractUpgradedEventEvent
  | RoundPendingChallengeEventEvent;
