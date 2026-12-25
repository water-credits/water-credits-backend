import {
  RoundState,
  StakeInfo,
  OracleConfig,
  RevealParams,
  RoundPhase,
  VerifiedClaim,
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
  pause(
    args: { caller: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  stake(
    args: { verifier: string | Address; amount: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  paused(options?: MethodOptions): Promise<AssembledTransaction<boolean>>;
  unpause(
    args: { caller: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  upgrade(
    args: { admin: string | Address; new_wasm_hash: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_round(
    args: { project_id: Uint8Array; round_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<RoundState | null>>;
  get_stake(
    args: { verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<StakeInfo>>;
  get_config(options?: MethodOptions): Promise<AssembledTransaction<OracleConfig>>;
  /**
   * Initialize the VWBA v2.0 MRV Attestation & Dispute Oracle.
   */
  initialize(
    args: {
      admin: string | Address;
      project_registry: string | Address;
      staking_token: string | Address;
      treasury: string | Address;
      pause_guardian: string | Address | null;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Open a new MRV reporting round for an active watershed project.
   * Callable by admin or any active accredited verifier.
   */
  open_round(
    args: {
      caller: string | Address;
      project_id: Uint8Array;
      period_start: bigint;
      period_end: bigint;
      methodology_hash: Uint8Array;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  add_verifier(
    args: { admin: string | Address; verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Transition round from Commit → Reveal once `commit_phase_secs` have elapsed.
   */
  begin_reveal(
    args: { project_id: Uint8Array; round_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Phase 1 (Commit): Verifier commits SHA-256 hash of their VWBA MRV assessment.
   */
  commit_claim(
    args: {
      verifier: string | Address;
      project_id: Uint8Array;
      round_id: bigint;
      nonce: bigint;
      commitment: Uint8Array;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Phase 2 (Reveal): Verifier reveals their VWBA MRV assessment and salt.
   * Once `min_verifiers` valid reveals arrive, median consensus is computed and
   * the round enters `PendingChallenge` for the configured dispute window.
   */
  reveal_claim(
    args: {
      verifier: string | Address;
      project_id: Uint8Array;
      round_id: bigint;
      params: RevealParams;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<RoundPhase>>;
  claim_unstake(
    args: { verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Challenge a `PendingChallenge` round before finalization by citing an IPFS
   * fraud-proof / discrepancy report CID. Halts minting until admin/governance resolves.
   */
  dispute_round(
    args: {
      challenger: string | Address;
      project_id: Uint8Array;
      round_id: bigint;
      reason_cid: string;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_verifiers(options?: MethodOptions): Promise<AssembledTransaction<Array<string>>>;
  update_config(
    args: { admin: string | Address; config: OracleConfig },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Phase 3 (Finalize): Callable by anyone once the challenge window has elapsed
   * (for `PendingChallenge`) or once `max_reveal_ledgers` has elapsed (to penalize
   * non-revealers and reject an under-subscribed round).
   */
  finalize_round(
    args: { project_id: Uint8Array; round_id: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<VerifiedClaim | null>>;
  transfer_admin(
    args: { admin: string | Address; new_admin: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Expose deterministic commitment hash so off-chain verifiers never drift on encoding.
   */
  commitment_hash(
    args: {
      project_id: Uint8Array;
      round_id: bigint;
      nonce: bigint;
      net_additional_m3: bigint;
      nitrogen_removed_g: bigint;
      phosphorus_removed_g: bigint;
      evidence_cid: string;
      salt: Uint8Array;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Uint8Array>>;
  remove_verifier(
    args: { admin: string | Address; verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  request_unstake(
    args: { verifier: string | Address; amount: bigint },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  /**
   * Resolve a disputed round (Protocol Council / admin only).
   * - If `uphold_dispute == true`: marks round `Rejected` (0 credits minted) and
   * optionally slashes all verifiers who revealed fraudulent data.
   * - If `uphold_dispute == false`: dismisses the dispute and immediately finalizes
   * and mints the verified credits.
   */
  resolve_dispute(
    args: {
      admin: string | Address;
      project_id: Uint8Array;
      round_id: bigint;
      uphold_dispute: boolean;
      slash_verifiers: boolean;
    },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<VerifiedClaim | null>>;
  get_active_round(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint | null>>;
  get_claim_history(
    args: { project_id: Uint8Array; offset: bigint; limit: number },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<Array<VerifiedClaim>>>;
  get_verifier_nonce(
    args: { project_id: Uint8Array; verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  is_verifier_active(
    args: { verifier: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<boolean>>;
  claim_history_count(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  project_round_count(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
  set_project_registry(
    args: { admin: string | Address; project_registry: string | Address },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<void>>;
  get_last_finalized_period_end(
    args: { project_id: Uint8Array },
    options?: MethodOptions,
  ): Promise<AssembledTransaction<bigint>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        'AAAAAAAAAAAAAAAFcGF1c2UAAAAAAAABAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA',
        'AAAAAAAAAAAAAAAFc3Rha2UAAAAAAAACAAAAAAAAAAh2ZXJpZmllcgAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAA=',
        'AAAAAAAAAAAAAAAGcGF1c2VkAAAAAAAAAAAAAQAAAAE=',
        'AAAAAQAAAAAAAAAAAAAACVN0YWtlSW5mbwAAAAAAAAMAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAOdW5zdGFrZV9hbW91bnQAAAAAAAsAAAAAAAAAFHVuc3Rha2VfYXZhaWxhYmxlX2F0AAAABg==',
        'AAAAAAAAAAAAAAAHdW5wYXVzZQAAAAABAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA',
        'AAAAAAAAAAAAAAAHdXBncmFkZQAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAADW5ld193YXNtX2hhc2gAAAAAAAPuAAAAIAAAAAA=',
        'AAAAAwAAAAAAAAAAAAAAClJvdW5kUGhhc2UAAAAAAAYAAAAAAAAABkNvbW1pdAAAAAAAAAAAAAAAAAAGUmV2ZWFsAAAAAAABAAAAAAAAABBQZW5kaW5nQ2hhbGxlbmdlAAAAAgAAAAAAAAAIRGlzcHV0ZWQAAAADAAAAAAAAAAlGaW5hbGl6ZWQAAAAAAAAEAAAAAAAAAAhSZWplY3RlZAAAAAU=',
        'AAAAAQAAAAAAAAAAAAAAClJvdW5kU3RhdGUAAAAAABAAAAAAAAAAEWNoYWxsZW5nZV9lbmRzX2F0AAAAAAAABgAAAAAAAAASZGlzcHV0ZV9jaGFsbGVuZ2VyAAAAAAPoAAAAEwAAAAAAAAASZGlzcHV0ZV9yZWFzb25fY2lkAAAAAAAQAAAAAAAAABBtZXRob2RvbG9neV9oYXNoAAAD7gAAACAAAAAAAAAACW9wZW5lZF9hdAAAAAAAAAYAAAAAAAAACnBlcmlvZF9lbmQAAAAAAAYAAAAAAAAADHBlcmlvZF9zdGFydAAAAAYAAAAAAAAABXBoYXNlAAAAAAAH0AAAAApSb3VuZFBoYXNlAAAAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAABZwcm9wb3NlZF9hZGRpdGlvbmFsX20zAAAAAAALAAAAAAAAABVwcm9wb3NlZF9ldmlkZW5jZV9jaWQAAAAAAAAQAAAAAAAAABNwcm9wb3NlZF9uaXRyb2dlbl9nAAAAAAsAAAAAAAAAFXByb3Bvc2VkX3Bob3NwaG9ydXNfZwAAAAAAAAsAAAAAAAAAFHJldmVhbF9vcGVuZWRfbGVkZ2VyAAAABAAAAAAAAAAHcmV2ZWFscwAAAAPqAAAH0AAAAA1SZXZlYWxlZEVudHJ5AAAAAAAAAAAAAAhyb3VuZF9pZAAAAAY=',
        'AAAAAAAAAAAAAAAJZ2V0X3JvdW5kAAAAAAAAAgAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAACHJvdW5kX2lkAAAABgAAAAEAAAPoAAAH0AAAAApSb3VuZFN0YXRlAAA=',
        'AAAAAAAAAAAAAAAJZ2V0X3N0YWtlAAAAAAAAAQAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAQAAB9AAAAAJU3Rha2VJbmZvAAAA',
        'AAAAAQAAAAAAAAAAAAAADE9yYWNsZUNvbmZpZwAAAAwAAABaRHVyYXRpb24gKHNlY29uZHMpIGFmdGVyIGNvbnNlbnN1cyBkdXJpbmcgd2hpY2ggYW55b25lIGNhbiBkaXNwdXRlIGEgY2xhaW0gYmVmb3JlIG1pbnRpbmcuAAAAAAAVY2hhbGxlbmdlX3dpbmRvd19zZWNzAAAAAAAABgAAAAAAAAARY29tbWl0X3BoYXNlX3NlY3MAAAAAAAAGAAAAj01heGltdW0gYWxsb3dlZCBkZXZpYXRpb24gKGluIGJwcykgb2YgYW4gaW5kaXZpZHVhbCByZXZlYWwgZnJvbSB0aGUgbWVkaWFuIGZvcgppbmZvcm1hdGlvbmFsIGF1ZGl0aW5nIC8gZnV0dXJlIHRpZ2h0ZW5pbmcgKGRlZmF1bHQgMTAwMCA9IDEwJSkuAAAAABFtYXhfZGV2aWF0aW9uX2JwcwAAAAAAAAQAAAAAAAAAEm1heF9yZXZlYWxfbGVkZ2VycwAAAAAABAAAAAAAAAAQbWF4X3NsYXNoX2Ftb3VudAAAAAsAAAAAAAAADW1heF92ZXJpZmllcnMAAAAAAAAEAAAAAAAAABJtaW5fcmV2ZWFsX2xlZGdlcnMAAAAAAAQAAAAAAAAAEG1pbl9zbGFzaF9hbW91bnQAAAALAAAAVE1pbmltdW0gU0VQLTQxIHN0YWtpbmcgdG9rZW4gY29sbGF0ZXJhbCByZXF1aXJlZCBwZXIgYWN0aXZlIHZlcmlmaWVyICgwID0gZGlzYWJsZWQpLgAAAAltaW5fc3Rha2UAAAAAAAALAAAAAAAAAA1taW5fdmVyaWZpZXJzAAAAAAAABAAAAE5TbGFzaCBwZXJjZW50YWdlIGluIGJwcyBmb3IgbWlzc2VkIHJldmVhbHMgLyB1cGhlbGQgZGlzcHV0ZXMgKG1heCA1MDAwID0gNTAlKS4AAAAAAA1zbGFzaF9wY3RfYnBzAAAAAAAABAAAAAAAAAAVdW5zdGFrZV9jb29sZG93bl9zZWNzAAAAAAAABg==',
        'AAAAAQAAAAAAAAAAAAAADFJldmVhbFBhcmFtcwAAAAYAAABHSVBGUyBDSUR2MSBwb2ludGluZyB0byB0aGUgZGV0ZXJtaW5pc3RpYyBWV0JBIHYyLjAgTVJWIEV2aWRlbmNlIEJ1bmRsZS4AAAAADGV2aWRlbmNlX2NpZAAAABAAAACoTmV0IGFkZGl0aW9uYWwgdm9sdW1ldHJpYyB3YXRlciBiZW5lZml0IGluIDctZGVjaW1hbCBzdHJvb3BzIChgMTBfMDAwXzAwMGAgPSAxIG3CsykuCk11c3QgYmUgYD49IDBgLiBXaGVuIGVjb2xvZ2ljYWwgcXVhbGl0eSBnYXRlcyBmYWlsIG9mZi1jaGFpbiwgdmVyaWZpZXJzIHN1Ym1pdCBgMGAuAAAAEW5ldF9hZGRpdGlvbmFsX20zAAAAAAAACwAAAE1WZXJpZmllZCBjby1iZW5lZml0IG5pdHJvZ2VuIGxvYWQgcmVkdWN0aW9uIGluIGdyYW1zIChub24tbmVnYXRpdmUgbWV0YWRhdGEpLgAAAAAAABJuaXRyb2dlbl9yZW1vdmVkX2cAAAAAAAsAAAAAAAAABW5vbmNlAAAAAAAABgAAAE9WZXJpZmllZCBjby1iZW5lZml0IHBob3NwaG9ydXMgbG9hZCByZWR1Y3Rpb24gaW4gZ3JhbXMgKG5vbi1uZWdhdGl2ZSBtZXRhZGF0YSkuAAAAABRwaG9zcGhvcnVzX3JlbW92ZWRfZwAAAAsAAAA6MzItYnl0ZSBzZWNyZXQgc2FsdCBjaG9zZW4gYnkgdGhlIHZlcmlmaWVyIGF0IGNvbW1pdCB0aW1lLgAAAAAABHNhbHQAAAPuAAAAIA==',
        'AAAAAAAAAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAADE9yYWNsZUNvbmZpZw==',
        'AAAAAAAAADpJbml0aWFsaXplIHRoZSBWV0JBIHYyLjAgTVJWIEF0dGVzdGF0aW9uICYgRGlzcHV0ZSBPcmFjbGUuAAAAAAAKaW5pdGlhbGl6ZQAAAAAABQAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAABBwcm9qZWN0X3JlZ2lzdHJ5AAAAEwAAAAAAAAANc3Rha2luZ190b2tlbgAAAAAAABMAAAAAAAAACHRyZWFzdXJ5AAAAEwAAAAAAAAAOcGF1c2VfZ3VhcmRpYW4AAAAAA+gAAAATAAAAAA==',
        'AAAAAAAAAHRPcGVuIGEgbmV3IE1SViByZXBvcnRpbmcgcm91bmQgZm9yIGFuIGFjdGl2ZSB3YXRlcnNoZWQgcHJvamVjdC4KQ2FsbGFibGUgYnkgYWRtaW4gb3IgYW55IGFjdGl2ZSBhY2NyZWRpdGVkIHZlcmlmaWVyLgAAAApvcGVuX3JvdW5kAAAAAAAFAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAAxwZXJpb2Rfc3RhcnQAAAAGAAAAAAAAAApwZXJpb2RfZW5kAAAAAAAGAAAAAAAAABBtZXRob2RvbG9neV9oYXNoAAAD7gAAACAAAAABAAAABg==',
        'AAAAAQAAAAAAAAAAAAAADVJldmVhbGVkRW50cnkAAAAAAAAFAAAAAAAAAAxldmlkZW5jZV9jaWQAAAAQAAAAAAAAABFuZXRfYWRkaXRpb25hbF9tMwAAAAAAAAsAAAAAAAAAEm5pdHJvZ2VuX3JlbW92ZWRfZwAAAAAACwAAAAAAAAAUcGhvc3Bob3J1c19yZW1vdmVkX2cAAAALAAAAAAAAAAh2ZXJpZmllcgAAABM=',
        'AAAAAQAAAAAAAAAAAAAADVZlcmlmaWVkQ2xhaW0AAAAAAAALAAAAAAAAAA5jcmVkaXRzX21pbnRlZAAAAAAACwAAAAAAAAAMZXZpZGVuY2VfY2lkAAAAEAAAAAAAAAAMZmluYWxpemVkX2F0AAAABgAAAAAAAAAQbWV0aG9kb2xvZ3lfaGFzaAAAA+4AAAAgAAAAAAAAABJuaXRyb2dlbl9yZW1vdmVkX2cAAAAAAAsAAAAAAAAACnBlcmlvZF9lbmQAAAAAAAYAAAAAAAAADHBlcmlvZF9zdGFydAAAAAYAAAAAAAAAFHBob3NwaG9ydXNfcmVtb3ZlZF9nAAAACwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAACHJvdW5kX2lkAAAABgAAAAAAAAAOdmVyaWZpZXJfY291bnQAAAAAAAQ=',
        'AAAAAAAAAAAAAAAMYWRkX3ZlcmlmaWVyAAAAAgAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAh2ZXJpZmllcgAAABMAAAAA',
        'AAAAAAAAAE5UcmFuc2l0aW9uIHJvdW5kIGZyb20gQ29tbWl0IOKGkiBSZXZlYWwgb25jZSBgY29tbWl0X3BoYXNlX3NlY3NgIGhhdmUgZWxhcHNlZC4AAAAAAAxiZWdpbl9yZXZlYWwAAAACAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAIcm91bmRfaWQAAAAGAAAAAA==',
        'AAAAAAAAAE1QaGFzZSAxIChDb21taXQpOiBWZXJpZmllciBjb21taXRzIFNIQS0yNTYgaGFzaCBvZiB0aGVpciBWV0JBIE1SViBhc3Nlc3NtZW50LgAAAAAAAAxjb21taXRfY2xhaW0AAAAFAAAAAAAAAAh2ZXJpZmllcgAAABMAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAAAAAAABW5vbmNlAAAAAAAABgAAAAAAAAAKY29tbWl0bWVudAAAAAAD7gAAACAAAAAA',
        'AAAAAAAAANlQaGFzZSAyIChSZXZlYWwpOiBWZXJpZmllciByZXZlYWxzIHRoZWlyIFZXQkEgTVJWIGFzc2Vzc21lbnQgYW5kIHNhbHQuCk9uY2UgYG1pbl92ZXJpZmllcnNgIHZhbGlkIHJldmVhbHMgYXJyaXZlLCBtZWRpYW4gY29uc2Vuc3VzIGlzIGNvbXB1dGVkIGFuZAp0aGUgcm91bmQgZW50ZXJzIGBQZW5kaW5nQ2hhbGxlbmdlYCBmb3IgdGhlIGNvbmZpZ3VyZWQgZGlzcHV0ZSB3aW5kb3cuAAAAAAAADHJldmVhbF9jbGFpbQAAAAQAAAAAAAAACHZlcmlmaWVyAAAAEwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAACHJvdW5kX2lkAAAABgAAAAAAAAAGcGFyYW1zAAAAAAfQAAAADFJldmVhbFBhcmFtcwAAAAEAAAfQAAAAClJvdW5kUGhhc2UAAA==',
        'AAAAAAAAAAAAAAANY2xhaW1fdW5zdGFrZQAAAAAAAAEAAAAAAAAACHZlcmlmaWVyAAAAEwAAAAA=',
        'AAAAAAAAAJ9DaGFsbGVuZ2UgYSBgUGVuZGluZ0NoYWxsZW5nZWAgcm91bmQgYmVmb3JlIGZpbmFsaXphdGlvbiBieSBjaXRpbmcgYW4gSVBGUwpmcmF1ZC1wcm9vZiAvIGRpc2NyZXBhbmN5IHJlcG9ydCBDSUQuIEhhbHRzIG1pbnRpbmcgdW50aWwgYWRtaW4vZ292ZXJuYW5jZSByZXNvbHZlcy4AAAAADWRpc3B1dGVfcm91bmQAAAAAAAAEAAAAAAAAAApjaGFsbGVuZ2VyAAAAAAATAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAIcm91bmRfaWQAAAAGAAAAAAAAAApyZWFzb25fY2lkAAAAAAAQAAAAAA==',
        'AAAAAAAAAAAAAAANZ2V0X3ZlcmlmaWVycwAAAAAAAAAAAAABAAAD6gAAABM=',
        'AAAAAAAAAAAAAAANdXBkYXRlX2NvbmZpZwAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAGY29uZmlnAAAAAAfQAAAADE9yYWNsZUNvbmZpZwAAAAA=',
        'AAAAAAAAANBQaGFzZSAzIChGaW5hbGl6ZSk6IENhbGxhYmxlIGJ5IGFueW9uZSBvbmNlIHRoZSBjaGFsbGVuZ2Ugd2luZG93IGhhcyBlbGFwc2VkCihmb3IgYFBlbmRpbmdDaGFsbGVuZ2VgKSBvciBvbmNlIGBtYXhfcmV2ZWFsX2xlZGdlcnNgIGhhcyBlbGFwc2VkICh0byBwZW5hbGl6ZQpub24tcmV2ZWFsZXJzIGFuZCByZWplY3QgYW4gdW5kZXItc3Vic2NyaWJlZCByb3VuZCkuAAAADmZpbmFsaXplX3JvdW5kAAAAAAACAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAIcm91bmRfaWQAAAAGAAAAAQAAA+gAAAfQAAAADVZlcmlmaWVkQ2xhaW0AAAA=',
        'AAAAAAAAAAAAAAAOdHJhbnNmZXJfYWRtaW4AAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAJbmV3X2FkbWluAAAAAAAAEwAAAAA=',
        'AAAABQAAAAAAAAAAAAAAEFJvdW5kT3BlbmVkRXZlbnQAAAABAAAADHJvdW5kX29wZW5lZAAAAAUAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAIcm91bmRfaWQAAAAGAAAAAQAAAAAAAAAMcGVyaW9kX3N0YXJ0AAAABgAAAAAAAAAAAAAACnBlcmlvZF9lbmQAAAAAAAYAAAAAAAAAAAAAABBtZXRob2RvbG9neV9oYXNoAAAD7gAAACAAAAAAAAAAAg==',
        'AAAAAAAAAFRFeHBvc2UgZGV0ZXJtaW5pc3RpYyBjb21taXRtZW50IGhhc2ggc28gb2ZmLWNoYWluIHZlcmlmaWVycyBuZXZlciBkcmlmdCBvbiBlbmNvZGluZy4AAAAPY29tbWl0bWVudF9oYXNoAAAAAAgAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAAAAAAABW5vbmNlAAAAAAAABgAAAAAAAAARbmV0X2FkZGl0aW9uYWxfbTMAAAAAAAALAAAAAAAAABJuaXRyb2dlbl9yZW1vdmVkX2cAAAAAAAsAAAAAAAAAFHBob3NwaG9ydXNfcmVtb3ZlZF9nAAAACwAAAAAAAAAMZXZpZGVuY2VfY2lkAAAAEAAAAAAAAAAEc2FsdAAAA+4AAAAgAAAAAQAAA+4AAAAg',
        'AAAAAAAAAAAAAAAPcmVtb3ZlX3ZlcmlmaWVyAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAA==',
        'AAAAAAAAAAAAAAAPcmVxdWVzdF91bnN0YWtlAAAAAAIAAAAAAAAACHZlcmlmaWVyAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAA==',
        'AAAAAAAAATVSZXNvbHZlIGEgZGlzcHV0ZWQgcm91bmQgKFByb3RvY29sIENvdW5jaWwgLyBhZG1pbiBvbmx5KS4KLSBJZiBgdXBob2xkX2Rpc3B1dGUgPT0gdHJ1ZWA6IG1hcmtzIHJvdW5kIGBSZWplY3RlZGAgKDAgY3JlZGl0cyBtaW50ZWQpIGFuZApvcHRpb25hbGx5IHNsYXNoZXMgYWxsIHZlcmlmaWVycyB3aG8gcmV2ZWFsZWQgZnJhdWR1bGVudCBkYXRhLgotIElmIGB1cGhvbGRfZGlzcHV0ZSA9PSBmYWxzZWA6IGRpc21pc3NlcyB0aGUgZGlzcHV0ZSBhbmQgaW1tZWRpYXRlbHkgZmluYWxpemVzCmFuZCBtaW50cyB0aGUgdmVyaWZpZWQgY3JlZGl0cy4AAAAAAAAPcmVzb2x2ZV9kaXNwdXRlAAAAAAUAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAAAAAAACHJvdW5kX2lkAAAABgAAAAAAAAAOdXBob2xkX2Rpc3B1dGUAAAAAAAEAAAAAAAAAD3NsYXNoX3ZlcmlmaWVycwAAAAABAAAAAQAAA+gAAAfQAAAADVZlcmlmaWVkQ2xhaW0AAAA=',
        'AAAAAAAAAAAAAAAQZ2V0X2FjdGl2ZV9yb3VuZAAAAAEAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAQAAA+gAAAAG',
        'AAAABQAAAAAAAAAAAAAAEkNsYWltUmV2ZWFsZWRFdmVudAAAAAAAAQAAAA5jbGFpbV9yZXZlYWxlZAAAAAAABQAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAh2ZXJpZmllcgAAABMAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAAAAAAAAAAAABFuZXRfYWRkaXRpb25hbF9tMwAAAAAAAAsAAAAAAAAAAAAAAAxldmlkZW5jZV9jaWQAAAAQAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAElJvdW5kRGlzcHV0ZWRFdmVudAAAAAAAAQAAAA5yb3VuZF9kaXNwdXRlZAAAAAAABAAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAABAAAAAAAAAApjaGFsbGVuZ2VyAAAAAAATAAAAAAAAAAAAAAAKcmVhc29uX2NpZAAAAAAAEAAAAAAAAAAC',
        'AAAABQAAAAAAAAAAAAAAElJvdW5kUmVqZWN0ZWRFdmVudAAAAAAAAQAAAA5yb3VuZF9yZWplY3RlZAAAAAAAAwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAABAAAAAAAAABFzbGFzaGVkX3ZlcmlmaWVycwAAAAAAAAQAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAARZ2V0X2NsYWltX2hpc3RvcnkAAAAAAAADAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAGb2Zmc2V0AAAAAAAGAAAAAAAAAAVsaW1pdAAAAAAAAAQAAAABAAAD6gAAB9AAAAANVmVyaWZpZWRDbGFpbQAAAA==',
        'AAAABQAAAAAAAAAAAAAAE0NsYWltQ29tbWl0dGVkRXZlbnQAAAAAAQAAAA9jbGFpbV9jb21taXR0ZWQAAAAABQAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAh2ZXJpZmllcgAAABMAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAAAAAAAAAAAAAVub25jZQAAAAAAAAYAAAAAAAAAAAAAAApjb21taXRtZW50AAAAAAPuAAAAIAAAAAAAAAAC',
        'AAAABQAAAAAAAAAAAAAAE1JvdW5kRmluYWxpemVkRXZlbnQAAAAAAQAAAA9yb3VuZF9maW5hbGl6ZWQAAAAABwAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAABAAAAAAAAAA5jcmVkaXRzX21pbnRlZAAAAAAACwAAAAAAAAAAAAAAEm5pdHJvZ2VuX3JlbW92ZWRfZwAAAAAACwAAAAAAAAAAAAAAFHBob3NwaG9ydXNfcmVtb3ZlZF9nAAAACwAAAAAAAAAAAAAADGV2aWRlbmNlX2NpZAAAABAAAAAAAAAAAAAAAAxmaW5hbGl6ZWRfYXQAAAAGAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAE1ZlcmlmaWVyU3Rha2VkRXZlbnQAAAAAAQAAAA92ZXJpZmllcl9zdGFrZWQAAAAAAgAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=',
        'AAAAAAAAAAAAAAASZ2V0X3ZlcmlmaWVyX25vbmNlAAAAAAACAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAQAAAAY=',
        'AAAAAAAAAAAAAAASaXNfdmVyaWZpZXJfYWN0aXZlAAAAAAABAAAAAAAAAAh2ZXJpZmllcgAAABMAAAABAAAAAQ==',
        'AAAABQAAAAAAAAAAAAAAFE91dGxpZXJEZXRlY3RlZEV2ZW50AAAAAQAAABBvdXRsaWVyX2RldGVjdGVkAAAABgAAAAAAAAAKcHJvamVjdF9pZAAAAAAD7gAAACAAAAABAAAAAAAAAAh2ZXJpZmllcgAAABMAAAABAAAAAAAAAAhyb3VuZF9pZAAAAAYAAAAAAAAAAAAAAAtyZXBvcnRlZF9tMwAAAAALAAAAAAAAAAAAAAAJbWVkaWFuX20zAAAAAAAACwAAAAAAAAAAAAAADWRldmlhdGlvbl9icHMAAAAAAAAEAAAAAAAAAAI=',
        'AAAABQAAAAAAAAAAAAAAFFZlcmlmaWVyU2xhc2hlZEV2ZW50AAAAAQAAABB2ZXJpZmllcl9zbGFzaGVkAAAAAwAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAGcmVhc29uAAAAAAAEAAAAAAAAAAI=',
        'AAAAAAAAAAAAAAATY2xhaW1faGlzdG9yeV9jb3VudAAAAAABAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAG',
        'AAAAAAAAAAAAAAATcHJvamVjdF9yb3VuZF9jb3VudAAAAAABAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAG',
        'AAAABQAAAAAAAAAAAAAAFUNvbnRyYWN0VXBncmFkZWRFdmVudAAAAAAAAAEAAAARY29udHJhY3RfdXBncmFkZWQAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAAAAAAA1uZXdfd2FzbV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAAg==',
        'AAAAAAAAAAAAAAAUc2V0X3Byb2plY3RfcmVnaXN0cnkAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAEHByb2plY3RfcmVnaXN0cnkAAAATAAAAAA==',
        'AAAABQAAAAAAAAAAAAAAGlJvdW5kUGVuZGluZ0NoYWxsZW5nZUV2ZW50AAAAAAABAAAAF3JvdW5kX3BlbmRpbmdfY2hhbGxlbmdlAAAAAAUAAAAAAAAACnByb2plY3RfaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAIcm91bmRfaWQAAAAGAAAAAQAAAAAAAAAUbWVkaWFuX2FkZGl0aW9uYWxfbTMAAAALAAAAAAAAAAAAAAAMZXZpZGVuY2VfY2lkAAAAEAAAAAAAAAAAAAAAEWNoYWxsZW5nZV9lbmRzX2F0AAAAAAAABgAAAAAAAAAC',
        'AAAAAAAAAAAAAAAdZ2V0X2xhc3RfZmluYWxpemVkX3BlcmlvZF9lbmQAAAAAAAABAAAAAAAAAApwcm9qZWN0X2lkAAAAAAPuAAAAIAAAAAEAAAAG',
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
    pause: this.txFromJson<void>,
    stake: this.txFromJson<void>,
    paused: this.txFromJson<boolean>,
    unpause: this.txFromJson<void>,
    upgrade: this.txFromJson<void>,
    get_round: this.txFromJson<RoundState | null>,
    get_stake: this.txFromJson<StakeInfo>,
    get_config: this.txFromJson<OracleConfig>,
    initialize: this.txFromJson<void>,
    open_round: this.txFromJson<bigint>,
    add_verifier: this.txFromJson<void>,
    begin_reveal: this.txFromJson<void>,
    commit_claim: this.txFromJson<void>,
    reveal_claim: this.txFromJson<RoundPhase>,
    claim_unstake: this.txFromJson<void>,
    dispute_round: this.txFromJson<void>,
    get_verifiers: this.txFromJson<Array<string>>,
    update_config: this.txFromJson<void>,
    finalize_round: this.txFromJson<VerifiedClaim | null>,
    transfer_admin: this.txFromJson<void>,
    commitment_hash: this.txFromJson<Uint8Array>,
    remove_verifier: this.txFromJson<void>,
    request_unstake: this.txFromJson<void>,
    resolve_dispute: this.txFromJson<VerifiedClaim | null>,
    get_active_round: this.txFromJson<bigint | null>,
    get_claim_history: this.txFromJson<Array<VerifiedClaim>>,
    get_verifier_nonce: this.txFromJson<bigint>,
    is_verifier_active: this.txFromJson<boolean>,
    claim_history_count: this.txFromJson<bigint>,
    project_round_count: this.txFromJson<bigint>,
    set_project_registry: this.txFromJson<void>,
    get_last_finalized_period_end: this.txFromJson<bigint>,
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
   * Build a topics filter row for the "RoundOpenedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  roundOpenedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    round_id?: bigint;
  }): string[] {
    return this.spec.eventTopicFilter('RoundOpenedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ClaimRevealedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  claimRevealedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    verifier?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('ClaimRevealedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "RoundDisputedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  roundDisputedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    round_id?: bigint;
  }): string[] {
    return this.spec.eventTopicFilter('RoundDisputedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "RoundRejectedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  roundRejectedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    round_id?: bigint;
  }): string[] {
    return this.spec.eventTopicFilter('RoundRejectedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ClaimCommittedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  claimCommittedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    verifier?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('ClaimCommittedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "RoundFinalizedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  roundFinalizedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    round_id?: bigint;
  }): string[] {
    return this.spec.eventTopicFilter('RoundFinalizedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "VerifierStakedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  verifierStakedEventEventFilter(topicValues?: { verifier?: string | Address }): string[] {
    return this.spec.eventTopicFilter('VerifierStakedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "OutlierDetectedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  outlierDetectedEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    verifier?: string | Address;
  }): string[] {
    return this.spec.eventTopicFilter('OutlierDetectedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "VerifierSlashedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  verifierSlashedEventEventFilter(topicValues?: { verifier?: string | Address }): string[] {
    return this.spec.eventTopicFilter('VerifierSlashedEvent', topicValues);
  }
  /**
   * Build a topics filter row for the "ContractUpgradedEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  contractUpgradedEventEventFilter(): string[] {
    return this.spec.eventTopicFilter('ContractUpgradedEvent');
  }
  /**
   * Build a topics filter row for the "RoundPendingChallengeEvent" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  roundPendingChallengeEventEventFilter(topicValues?: {
    project_id?: Uint8Array;
    round_id?: bigint;
  }): string[] {
    return this.spec.eventTopicFilter('RoundPendingChallengeEvent', topicValues);
  }
}
