import { Address } from '@stellar/stellar-sdk';

/**
 * Event: BurnEvent
 */
export interface BurnEventEvent {
  name: 'BurnEvent';
  data: {
    from: string;
    amount: bigint;
  };
}

/**
 * Event: PausedEvent
 */
export interface PausedEventEvent {
  name: 'PausedEvent';
  data: {
    caller?: string;
    paused?: boolean;
  };
}

/**
 * Event: RetireEvent
 */
export interface RetireEventEvent {
  name: 'RetireEvent';
  data: {
    holder: string;
    amount?: bigint;
    beneficiary?: string;
    purpose?: string;
    metadata_uri?: string;
    certificate_index?: bigint;
    registry_record_id?: bigint | null;
  };
}

/**
 * Event: ApproveEvent
 */
export interface ApproveEventEvent {
  name: 'ApproveEvent';
  data: {
    from: string;
    spender: string;
    amount?: bigint;
    live_until_ledger?: number;
  };
}

/**
 * Event: TransferEvent
 */
export interface TransferEventEvent {
  name: 'TransferEvent';
  data: {
    from: string;
    to: string;
    amount: bigint;
  };
}

/**
 * Struct: CreditMetadata
 */
export interface CreditMetadata {
  /**
   * HydroBASINS watershed basin identifier.
   */
  hydrobasins_id: string;
  issuance_date: bigint;
  /**
   * WRI VWBA v2.0 methodology identifier.
   */
  methodology_id: string;
  project_id: Uint8Array;
  /**
   * Issuance vintage year (e.g., 2026).
   */
  vintage_year: number;
}

/**
 * Event: MintVerifiedEvent
 */
export interface MintVerifiedEventEvent {
  name: 'MintVerifiedEvent';
  data: {
    to: string;
    amount?: bigint;
    claim_id?: bigint;
    evidence_cid?: string;
  };
}

/**
 * Event: AdminProposedEvent
 */
export interface AdminProposedEventEvent {
  name: 'AdminProposedEvent';
  data: {
    current_admin: string;
    new_admin?: string;
    active_after?: bigint;
  };
}

/**
 * Struct: RetirementCertificate
 */
export interface RetirementCertificate {
  amount: bigint;
  beneficiary: string;
  hydrobasins_id: string;
  metadata_uri: string;
  project_id: Uint8Array;
  purpose: string;
  registry_record_id: bigint | null;
  retiree: string;
  timestamp: bigint;
  vintage_year: number;
}

/**
 * Event: AdminTransferredEvent
 */
export interface AdminTransferredEventEvent {
  name: 'AdminTransferredEvent';
  data: {
    old_admin: string;
    new_admin?: string;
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
export type ContractEvent =
  | BurnEventEvent
  | PausedEventEvent
  | RetireEventEvent
  | ApproveEventEvent
  | TransferEventEvent
  | MintVerifiedEventEvent
  | AdminProposedEventEvent
  | AdminTransferredEventEvent
  | ContractUpgradedEventEvent;
