import { Address } from '@stellar/stellar-sdk';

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
 * Event: ProjectCapUpdatedEvent
 */
export interface ProjectCapUpdatedEventEvent {
  name: 'ProjectCapUpdatedEvent';
  data: {
    project_id: Uint8Array;
    new_annual_cap_m3?: bigint;
  };
}

/**
 * Event: ProjectRegisteredEvent
 */
export interface ProjectRegisteredEventEvent {
  name: 'ProjectRegisteredEvent';
  data: {
    project_id: Uint8Array;
    owner: string;
    name?: string;
    hydrobasins_id?: string;
    methodology_id?: string;
    credit_token?: string;
    vintage_year?: number;
    annual_cap_m3?: bigint;
    registered_at?: bigint;
  };
}

/**
 * Event: ProjectOwnerChangedEvent
 */
export interface ProjectOwnerChangedEventEvent {
  name: 'ProjectOwnerChangedEvent';
  data: {
    project_id: Uint8Array;
    old_owner?: string;
    new_owner?: string;
  };
}

/**
 * Event: ProjectStatusChangedEvent
 */
export interface ProjectStatusChangedEventEvent {
  name: 'ProjectStatusChangedEvent';
  data: {
    project_id: Uint8Array;
    old_status?: string;
    new_status?: string;
  };
}

/**
 * Shared on-chain project metadata returned by `project_registry` and consumed
 * directly by `mrv_oracle` so project state never drifts between contracts.
 */
export interface ProjectInfo {
  /**
   * Maximum mintable credits (in 7-decimal stroops, 10^7 = 1 m³) per vintage/cap.
   */
  annual_cap_m3: bigint;
  area_hectares: bigint;
  /**
   * IPFS CID of the verified pre-project baseline & counterfactual specification.
   */
  baseline_spec_cid: string;
  credit_token: string;
  /**
   * HydroBASINS watershed basin identifier (e.g., "HB06-1060000010").
   */
  hydrobasins_id: string;
  id: Uint8Array;
  /**
   * Latitude in microdegrees (WGS84 × 10^6).
   */
  latitude: bigint;
  /**
   * Longitude in microdegrees (WGS84 × 10^6).
   */
  longitude: bigint;
  /**
   * Approved VWBA v2.0 methodology identifier (e.g., "VWBA-2.0-WETLAND").
   */
  methodology_id: string;
  name: string;
  owner: string;
  registered_at: bigint;
  status: string;
  vintage_year: number;
}
export type ContractEvent =
  | ContractUpgradedEventEvent
  | ProjectCapUpdatedEventEvent
  | ProjectRegisteredEventEvent
  | ProjectOwnerChangedEventEvent
  | ProjectStatusChangedEventEvent;
