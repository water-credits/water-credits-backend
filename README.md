<div align="center">

# 🖥️ water-credits-backend

### *NestJS API, Soroban Protocol 30 Indexer & WRI VWBA v2.0 MRV Engine*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![NestJS](https://img.shields.io/badge/NestJS-10.3-E0234E)](https://nestjs.com)
[![Stellar SDK](https://img.shields.io/badge/@stellar/stellar--sdk-17.5.0-7B2FBE)](https://github.com/stellar/js-stellar-sdk)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178C6)](https://typescriptlang.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1)](https://postgresql.org)

**The off-chain orchestration, WRI VWBA v2.0 MRV calculation, Soroban event indexing, and non-custodial Stellar transaction preparation layer for the Water Credits Protocol.**

</div>

---

## 🌊 Overview

`water-credits-backend` connects real-world watershed IoT telemetry to the five Soroban Protocol 30 contracts in `water-credits-contracts`:

- **Zero-Drift Contract Bindings:** Imports auto-generated TypeScript clients/types from compiled Soroban 30 WASMs under `src/modules/stellar/bindings/` (`credit_token`, `project_registry`, `mrv_oracle`, `retirement_registry`, `governance`).
- **Deterministic WRI VWBA v2.0 MRV Engine:** `CreditScoringService` (`src/modules/oracle/credit-scoring.service.ts`) enforces strict counterfactual additionality, pass/fail ecological water-quality gates (pH, DO, turbidity, temperature), nutrient removal co-benefits, and emits SHA-256 verifiable Evidence Bundles for IPFS pinning.
- **Strictly Non-Custodial User Transactions:** User-initiated on-chain actions (`retire`, `vote`) use two-phase XDR flows (`prepare` → client wallet signs via Freighter/LOBSTR/xBull → `submit`). User private keys never touch the backend.
- **Public ESG Certificate Verification:** Unauthenticated `GET /api/v1/credits/certificates/:id/verify` endpoint lets auditors and buyers verify retired m³ volumes, VWBA methodologies, IPFS certificates, and live Stellar Expert transaction links.
- **Soroban Event Indexer:** Polls `rpc.Server.getEvents()` with durable ledger cursors and decodes standard SEP-41 (`transfer`, `approve`, `burn`) and `#[contractevent]` (`mint`, `retire`, `round_finalized`, `proposal_executed`, `vote_cast`) events.

---

## 🔌 Key Stellar & MRV API Endpoints

| Endpoint | Auth | Description |
|---|---|---|
| `GET /api/v1/credits` | Bearer | Global credit overview combining DB records & live SEP-41 on-chain `total_supply`/`total_retired` |
| `GET /api/v1/credits/projects/:projectId` | Bearer | Project-level SEP-41 balances, supply, and retirement history |
| `POST /api/v1/credits/retire/prepare` | Bearer | Validates on-chain SEP-41 balance and returns unsigned `retire()` Soroban XDR + `networkPassphrase` |
| `POST /api/v1/credits/retire/submit` | Bearer | Broadcasts wallet-signed retirement XDR to Stellar and confirms the retirement record |
| `GET /api/v1/credits/certificates/:id/verify` | **Public** | Verifies a Water Stewardship Certificate by UUID or Stellar tx hash (returns Stellar Expert & IPFS links) |
| `POST /api/v1/sensors/readings` | Device Key | Ingests Ed25519-signed watershed IoT readings with replay protection |
| `POST /api/v1/oracle/trigger` | Admin/Oracle | Runs VWBA v2.0 MRV aggregation and queues `mrv_oracle` submission |
| `GET /api/v1/health` | Public | API, PostgreSQL, Redis, and Soroban event indexer lag health |

---

## 🌐 Live Stellar Testnet Configuration

Pre-configured in [.env.example](.env.example) against Protocol 30 Testnet:

```env
STELLAR_NETWORK=testnet
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
STELLAR_RPC_URL=https://soroban-testnet.stellar.org
STELLAR_PASSPHRASE=Test SDF Network ; September 2015

CONTRACT_PROJECT_REGISTRY=CBX5IXMOAV535OLJ66QZCCX6KYA2WK4WFA4K67XURQMJP753SRO5Z4YX
CONTRACT_MRV_ORACLE=CAIK5VBCEZWMAXQNPID75XPBTWKTUMIFD5664I2LRJDCX4QSRFFQLTEP
CONTRACT_RETIREMENT_REGISTRY=CA3RE47ONAU2JBL4YKIEPQCMSXZEETBY2DGRXREGP4B6LHCVQK4CYFN4
CONTRACT_GOVERNANCE=CDBGDYJT2GHTGDBZEKYU6BL3KXKBEEH7A3ITPBPSYV3KNBZ4TKOJPUHN
```

---

## 🛠️ Local Setup, Build & Test

```bash
cp .env.example .env
npm install

# Build NestJS application
npm run build

# Run full Jest unit test suite (47 suites, 671 tests)
npm test

# Start development server
npm run start:dev
```

### Regenerating Contract Bindings After Contract Updates

```bash
for c in credit_token project_registry mrv_oracle retirement_registry governance; do
  npx stellar-sdk generate \
    --wasm "../water-credits-contracts/target/wasms/${c}.wasm" \
    --output-dir "src/modules/stellar/bindings/${c}" \
    --overwrite
done
```

---

## 📄 License

MIT — see [LICENSE](LICENSE).
