import { CreditScoringService } from './credit-scoring.service';
import { GovernanceConfig } from '../governance/entities/governance-config.entity';

describe('CreditScoringService (WRI VWBA v2.0 MRV Engine)', () => {
  let service: CreditScoringService;
  const defaultConfig = {
    phMin: 6.5,
    phMax: 8.5,
    doThreshold: 5.0,
    tempPenaltyDelta: 2.0,
    weightVolumetric: 1.0,
    weightNitrogen: 10.0,
    weightPhosphorus: 100.0,
  } as GovernanceConfig;

  beforeEach(() => {
    service = new CreditScoringService();
  });

  it('computes net additional m³ and nutrient co-benefits for VWBA-2.0-WETLAND', () => {
    const res = service.assessVwbaBenefit({
      projectId: 'proj-tana-1',
      methodologyId: 'VWBA-2.0-WETLAND',
      areaHectares: 100,
      periodSeconds: 3600,
      readings: {
        ph: 7.2,
        dissolvedOxygen: 7.5,
        turbidity: 8.0,
        temperature: 22.0,
        inflowLps: 500,
        outflowLps: 300,
        baselineRetentionLps: 50,
        baselineNitrogen: 8.0,
        nitrogen: 3.0,
        baselinePhosphorus: 1.5,
        phosphorus: 0.5,
      },
      config: defaultConfig,
    });

    // retained = (500 - 300) * 3.6 = 720 m³; baseline = 50 * 3.6 = 180 m³ -> net = 540 m³
    expect(res.ecologicalGate.passed).toBe(true);
    expect(res.netAdditionalM3.toNumber()).toBeCloseTo(540, 5);
    expect(res.netAdditionalStroops).toBe(5_400_000_000n);
    // treated outflow = 300 * 3.6 = 1080 m³ -> N removed = (8 - 3) * 1080 = 5400 g
    expect(res.nitrogenRemovedG).toBe(5400n);
    expect(res.phosphorusRemovedG).toBe(1080n);
    expect(res.evidenceDigestHex).toHaveLength(64);
  });

  it('issues strictly 0 credits when ecological quality gate fails (no polluted water credits)', () => {
    const res = service.assessVwbaBenefit({
      projectId: 'proj-tana-1',
      methodologyId: 'VWBA-2.0-WETLAND',
      areaHectares: 100,
      periodSeconds: 3600,
      readings: {
        ph: 4.8, // acidic failure
        dissolvedOxygen: 3.0, // hypoxic failure
        turbidity: 40.0, // high turbidity failure
        temperature: 22.0,
        inflowLps: 500,
        outflowLps: 300,
        baselineRetentionLps: 0,
      },
      config: defaultConfig,
    });

    expect(res.ecologicalGate.passed).toBe(false);
    expect(res.ecologicalGate.failures.length).toBeGreaterThanOrEqual(3);
    expect(res.netAdditionalM3.toNumber()).toBe(0);
    expect(res.netAdditionalStroops).toBe(0n);
  });

  it('enforces additionality: raw stream flow without retention yields 0 credits', () => {
    const res = service.assessVwbaBenefit({
      projectId: 'proj-tana-1',
      methodologyId: 'VWBA-2.0-WETLAND',
      areaHectares: 100,
      periodSeconds: 3600,
      readings: {
        ph: 7.1,
        dissolvedOxygen: 7.0,
        turbidity: 5.0,
        temperature: 20.0,
        flowRate: 500, // outflow only, zero retention above baseline
      },
      config: defaultConfig,
    });

    expect(res.ecologicalGate.passed).toBe(true);
    expect(res.netAdditionalM3.toNumber()).toBe(0);
  });

  it('computes return-flow-adjusted water savings for VWBA-2.0-AGRI-DRIP', () => {
    const res = service.assessVwbaBenefit({
      projectId: 'proj-rift-1',
      methodologyId: 'VWBA-2.0-AGRI-DRIP',
      areaHectares: 10,
      periodSeconds: 86400, // 1 day
      readings: {
        ph: 7.0,
        dissolvedOxygen: 6.5,
        turbidity: 10,
        temperature: 24,
        baselineIrrigationM3PerHaDay: 50, // 500 m³/day baseline
        meteredIrrigationM3: 300, // 200 m³ saved
        returnFlowAdjustmentFactor: 0.8, // 160 m³ net additional
      },
      config: defaultConfig,
    });

    expect(res.ecologicalGate.passed).toBe(true);
    expect(res.netAdditionalM3.toNumber()).toBeCloseTo(160, 5);
    expect(res.netAdditionalStroops).toBe(1_600_000_000n);
  });
});
