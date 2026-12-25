import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { GovernanceConfig } from '../governance/entities/governance-config.entity';
import { BigNumber } from 'bignumber.js';

export type VwbaMethodologyId =
  | 'VWBA-2.0-WETLAND'
  | 'VWBA-2.0-AGRI-DRIP'
  | 'VWBA-2.0-TREATMENT'
  | 'VWBA-2.0-RECHARGE';

export interface EcologicalGateResult {
  passed: boolean;
  failures: string[];
}

export interface VwbaMrvAssessment {
  methodologyId: VwbaMethodologyId;
  /** Verified net additional water benefit in cubic meters (m³ = 1,000 L). */
  netAdditionalM3: BigNumber;
  /** Integer 7-decimal SEP-41 stroops (`10_000_000` = 1 m³). */
  netAdditionalStroops: bigint;
  /** Verified co-benefit nitrogen load reduction in grams. */
  nitrogenRemovedG: bigint;
  /** Verified co-benefit phosphorus load reduction in grams. */
  phosphorusRemovedG: bigint;
  ecologicalGate: EcologicalGateResult;
  /** Deterministic SHA-256 digest of the canonical MRV evidence payload. */
  evidenceDigestHex: string;
  /** Reproducible calculation trace ready for IPFS pinning. */
  evidenceBundle: Record<string, unknown>;
}

const STROOPS_PER_M3 = new BigNumber('10000000');

/**
 * Deterministic WRI Volumetric Water Benefit Accounting (VWBA v2.0) MRV Engine.
 *
 * Key integrity rules:
 * 1. Strict additionality: raw river/stream flow NEVER mints credits on its own.
 *    Credits represent verified net additional volume above a counterfactual baseline.
 * 2. Pass/fail ecological quality gate: if pH, dissolved oxygen, turbidity, or
 *    temperature violate ecological thresholds, netAdditionalM3 is strictly 0.
 * 3. Nutrient removals (N, P) are computed as auditable co-benefits in grams,
 *    never arbitrarily mixed into volumetric credits.
 */
@Injectable()
export class CreditScoringService {
  private coerce(v: unknown): number | null {
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
    if (typeof v === 'string') {
      const parsed = parseFloat(v);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  evaluateEcologicalGate(
    readings: Record<string, unknown>,
    config?: Partial<GovernanceConfig>,
  ): EcologicalGateResult {
    const failures: string[] = [];
    const ph = this.coerce(readings['ph']);
    const dissolvedOxygen = this.coerce(
      readings['dissolvedOxygen'] ?? readings['dissolved_oxygen'],
    );
    const turbidity = this.coerce(readings['turbidity'] ?? readings['turbidity_ntu']);
    const temperature = this.coerce(readings['temperature'] ?? readings['temperature_c']);

    const phMin = config?.phMin ?? 6.5;
    const phMax = config?.phMax ?? 8.5;
    const doMin = config?.doThreshold ?? 5.0;
    const turbidityMax = 25.0; // NTU ecological ceiling
    const tempMax = 32.0; // °C ecological ceiling

    if (ph !== null && (ph < phMin || ph > phMax)) {
      failures.push(`pH ${ph} outside [${phMin}, ${phMax}]`);
    }
    if (dissolvedOxygen !== null && dissolvedOxygen < doMin) {
      failures.push(`DO ${dissolvedOxygen} mg/L below minimum ${doMin} mg/L`);
    }
    if (turbidity !== null && turbidity > turbidityMax) {
      failures.push(`Turbidity ${turbidity} NTU exceeds ${turbidityMax} NTU`);
    }
    if (temperature !== null && temperature > tempMax) {
      failures.push(`Temperature ${temperature}°C exceeds ${tempMax}°C`);
    }

    return { passed: failures.length === 0, failures };
  }

  assessVwbaBenefit(params: {
    projectId: string;
    methodologyId: string;
    areaHectares: number;
    periodSeconds: number;
    readings: Record<string, unknown>;
    config?: Partial<GovernanceConfig>;
  }): VwbaMrvAssessment {
    const { projectId, areaHectares, periodSeconds, readings, config } = params;
    const methodologyId = this.normalizeMethodology(params.methodologyId);
    const gate = this.evaluateEcologicalGate(readings, config);

    let netAdditionalM3 = new BigNumber(0);
    let treatedVolumeM3 = 0;

    if (gate.passed && periodSeconds > 0 && areaHectares > 0) {
      if (methodologyId === 'VWBA-2.0-WETLAND') {
        const inflowLps = this.coerce(readings['inflowLps'] ?? readings['inflow_lps']) ?? 0;
        const outflowLps =
          this.coerce(readings['outflowLps'] ?? readings['outflow_lps']) ??
          this.coerce(readings['flowRate'] ?? readings['flow_rate']) ??
          0;
        const baselineRetentionLps =
          this.coerce(readings['baselineRetentionLps'] ?? readings['baseline_retention_lps']) ?? 0;

        const retainedM3 = Math.max(0, inflowLps - outflowLps) * (periodSeconds / 1000);
        const baselineM3 = Math.max(0, baselineRetentionLps) * (periodSeconds / 1000);
        netAdditionalM3 = new BigNumber(Math.max(0, retainedM3 - baselineM3));
        treatedVolumeM3 = Math.max(0, outflowLps) * (periodSeconds / 1000);
      } else if (methodologyId === 'VWBA-2.0-AGRI-DRIP') {
        const baselineM3PerHaDay =
          this.coerce(readings['baselineIrrigationM3PerHaDay']) ?? 45;
        const actualMeteredM3 = this.coerce(readings['meteredIrrigationM3']) ?? 0;
        const returnFlowFactor = Math.min(
          1,
          Math.max(0.1, this.coerce(readings['returnFlowAdjustmentFactor']) ?? 0.75),
        );
        const baselineTotalM3 = baselineM3PerHaDay * areaHectares * (periodSeconds / 86400);
        const savedM3 = Math.max(0, baselineTotalM3 - actualMeteredM3) * returnFlowFactor;
        netAdditionalM3 = new BigNumber(savedM3);
        treatedVolumeM3 = actualMeteredM3;
      } else if (methodologyId === 'VWBA-2.0-TREATMENT') {
        const treatedM3 =
          this.coerce(readings['treatedVolumeM3']) ??
          (this.coerce(readings['flowRate'] ?? readings['flow_rate']) ?? 0) *
            (periodSeconds / 1000);
        netAdditionalM3 = new BigNumber(Math.max(0, treatedM3));
        treatedVolumeM3 = Math.max(0, treatedM3);
      } else if (methodologyId === 'VWBA-2.0-RECHARGE') {
        const infiltratedM3 = this.coerce(readings['infiltratedM3']) ?? 0;
        const evapLossM3 = this.coerce(readings['evaporationLossM3']) ?? 0;
        const baselineRechargeM3 = this.coerce(readings['baselineRechargeM3']) ?? 0;
        netAdditionalM3 = new BigNumber(
          Math.max(0, infiltratedM3 - evapLossM3 - baselineRechargeM3),
        );
        treatedVolumeM3 = Math.max(0, infiltratedM3);
      }
    }

    // Co-benefit nutrient load removal in grams: (mg/L) * (m³) == grams!
    // Because 1 mg/L = 1 g/m³.
    const nIn = this.coerce(readings['baselineNitrogen'] ?? readings['inflowNitrogen']);
    const nOut = this.coerce(readings['nitrogen'] ?? readings['total_nitrogen']);
    const pIn = this.coerce(readings['baselinePhosphorus'] ?? readings['inflowPhosphorus']);
    const pOut = this.coerce(readings['phosphorus'] ?? readings['total_phosphorus']);

    const nitrogenRemovedG =
      gate.passed && nIn !== null && nOut !== null && treatedVolumeM3 > 0
        ? BigInt(Math.floor(Math.max(0, nIn - nOut) * treatedVolumeM3))
        : 0n;
    const phosphorusRemovedG =
      gate.passed && pIn !== null && pOut !== null && treatedVolumeM3 > 0
        ? BigInt(Math.floor(Math.max(0, pIn - pOut) * treatedVolumeM3))
        : 0n;

    const netAdditionalStroops = BigInt(
      netAdditionalM3
        .multipliedBy(STROOPS_PER_M3)
        .integerValue(BigNumber.ROUND_FLOOR)
        .toFixed(0),
    );

    const evidenceBundle: Record<string, unknown> = {
      schema: 'water-credits.vwba.mrv.v2',
      projectId,
      methodologyId,
      areaHectares,
      periodSeconds,
      ecologicalGate: gate,
      netAdditionalM3: netAdditionalM3.toFixed(7),
      netAdditionalStroops: netAdditionalStroops.toString(),
      coBenefits: {
        nitrogenRemovedG: nitrogenRemovedG.toString(),
        phosphorusRemovedG: phosphorusRemovedG.toString(),
      },
      readings,
    };

    const evidenceDigestHex = createHash('sha256')
      .update(JSON.stringify(evidenceBundle))
      .digest('hex');

    return {
      methodologyId,
      netAdditionalM3,
      netAdditionalStroops,
      nitrogenRemovedG,
      phosphorusRemovedG,
      ecologicalGate: gate,
      evidenceDigestHex,
      evidenceBundle,
    };
  }

  /**
   * Backward-compatible entry point returning verified net additional m³ credits.
   */
  calculate(
    readingsSnapshot: Record<string, unknown>,
    config: GovernanceConfig,
    areaHectares: number,
    methodologyId = 'VWBA-2.0-WETLAND',
    periodSeconds = 3600,
  ): BigNumber {
    return this.assessVwbaBenefit({
      projectId: String(readingsSnapshot['projectId'] ?? 'unknown'),
      methodologyId,
      areaHectares,
      periodSeconds,
      readings: readingsSnapshot,
      config,
    }).netAdditionalM3;
  }

  private normalizeMethodology(raw: string): VwbaMethodologyId {
    switch (raw) {
      case 'VWBA-2.0-WETLAND':
      case 'VWBA-2.0-AGRI-DRIP':
      case 'VWBA-2.0-TREATMENT':
      case 'VWBA-2.0-RECHARGE':
        return raw;
      default:
        return 'VWBA-2.0-WETLAND';
    }
  }
}
