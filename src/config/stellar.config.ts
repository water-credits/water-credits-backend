import { registerAs } from '@nestjs/config';

export default registerAs('stellar', () => ({
  network: process.env.STELLAR_NETWORK || 'testnet',
  horizonUrl: process.env.STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org',
  rpcUrl: process.env.STELLAR_RPC_URL || 'https://soroban-testnet.stellar.org',
  passphrase: process.env.STELLAR_PASSPHRASE || 'Test SDF Network ; September 2015',
  backendSecret: process.env.STELLAR_BACKEND_SECRET || 'SDN...TODO',
  simulationSecret: process.env.STELLAR_SIMULATION_SECRET || '',
  requireSigningKey: process.env.STELLAR_REQUIRE_SIGNING_KEY === 'true',
  // ── Deployed v2.0 Soroban Contract Addresses ─────────────────────────────
  contractProjectRegistry: process.env.CONTRACT_PROJECT_REGISTRY || '',
  contractMrvOracle:
    process.env.CONTRACT_MRV_ORACLE || process.env.CONTRACT_VERIFICATION_ORACLE || '',
  contractRetirementRegistry: process.env.CONTRACT_RETIREMENT_REGISTRY || '',
  contractGovernance: process.env.CONTRACT_GOVERNANCE || '',
}));
