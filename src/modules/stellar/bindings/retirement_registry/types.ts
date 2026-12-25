import { Address } from '@stellar/stellar-sdk';

/**
 * Struct: RetirementRecord
 */
export interface RetirementRecord {
  amount: bigint;
  beneficiary: string;
  credit_token: string;
  hydrobasins_id: string;
  id: bigint;
  metadata_uri: string;
  project_id: Uint8Array;
  purpose: string;
  retiree: string;
  timestamp: bigint;
  vintage_year: number;
}

/**
 * Event: CallerAuthorizedEvent
 */
export interface CallerAuthorizedEventEvent {
  name: 'CallerAuthorizedEvent';
  data: {
    caller: string;
    authorized?: boolean;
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
 * Event: RetirementRecordedEvent
 */
export interface RetirementRecordedEventEvent {
  name: 'RetirementRecordedEvent';
  data: {
    retiree: string;
    project_id: Uint8Array;
    record_id?: bigint;
    beneficiary?: string;
    hydrobasins_id?: string;
    vintage_year?: number;
    credit_token?: string;
    amount?: bigint;
    purpose?: string;
    metadata_uri?: string;
    timestamp?: bigint;
  };
}
export type ContractEvent =
  | CallerAuthorizedEventEvent
  | ContractUpgradedEventEvent
  | RetirementRecordedEventEvent;
