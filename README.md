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

## 📋 Table of Contents

- [Overview](#-overview)
- [Architecture](#-architecture)
- [Module Reference](#-module-reference)
- [Database Schema](#-database-schema)
- [API Reference](#-api-reference)
- [Queue Architecture](#-queue-architecture)
- [Stellar Integration](#-stellar-integration)
- [WebSocket Events](#-websocket-events)
- [Authentication Flow](#-authentication-flow)
- [Environment Configuration](#-environment-configuration)
- [Deployment & Local Setup](#-deployment--local-setup)
- [Testing Strategy](#-testing-strategy)
- [Security](#-security)
- [Contributing](#-contributing)
- [Contact](#-contact)
- [License](#-license)

---

## 🌊 Overview

`water-credits-backend` connects real-world watershed IoT telemetry to the five Soroban Protocol 30 contracts in `water-credits-contracts`:

- **Zero-Drift Contract Bindings:** Imports auto-generated TypeScript clients/types from compiled Soroban 30 WASMs under `src/modules/stellar/bindings/` (`credit_token`, `project_registry`, `mrv_oracle`, `retirement_registry`, `governance`).
- **Deterministic WRI VWBA v2.0 MRV Engine:** `CreditScoringService` (`src/modules/oracle/credit-scoring.service.ts`) enforces strict counterfactual additionality, pass/fail ecological water-quality gates (pH, DO, turbidity, temperature), nutrient removal co-benefits, and emits SHA-256 verifiable Evidence Bundles for IPFS pinning.
- **Strictly Non-Custodial User Transactions:** User-initiated on-chain actions (`retire`, `vote`) use two-phase XDR flows (`prepare` → client wallet signs via Freighter/LOBSTR/xBull → `submit`). User private keys never touch the backend.
- **Public ESG Certificate Verification:** Unauthenticated `GET /api/v1/credits/certificates/:id/verify` endpoint lets auditors and buyers verify retired m³ volumes, VWBA methodologies, IPFS certificates, and live Stellar Expert transaction links.
- **Soroban Event Indexer:** Polls `rpc.Server.getEvents()` with durable ledger cursors and decodes standard SEP-41 (`transfer`, `approve`, `burn`) and `#[contractevent]` (`mint`, `retire`, `round_finalized`, `proposal_executed`, `vote_cast`) events.

### What This Backend Is NOT
- **Not a blockchain node** — Talks to Stellar Horizon & Soroban RPC.
- **Not a custodial wallet** — User private keys never touch this server.
- **Not the source of truth** — Final settlement happens on Soroban; PostgreSQL acts as an indexed query/analytics cache.

---

## 🏗️ Architecture

```
Angular Frontend / ESG Auditors
   │  REST (JWT + Public Verify) & Socket.IO (/notifications)
   ▼
NestJS Application (Helmet, CORS, Throttler, ValidationPipe)
   ├── Auth & Users       (Stellar Ed25519 challenge-response + JWT)
   ├── Projects           (Watershed CRUD, soft deletes, HydroBASINS metadata)
   ├── Sensors            (Ed25519 device signature verification, Bull ingestion, staleness cron)
   ├── Oracle (MRV)       (VWBA v2.0 MRV engine, Bull submission queue, commit-reveal)
   ├── Credits            (SEP-41 balances, non-custodial prepare/submit retire, IPFS certs)
   ├── Governance         (Council proposals, percentage quorum, timelock sync)
   ├── Indexer            (Durable ledger cursor polling Soroban rpc.Server.getEvents)
   ├── Analytics          (Redis-cached protocol & watershed metrics)
   └── Notifications      (WebSocket + Nodemailer SMTP)
         │
         ├── PostgreSQL 15 (TypeORM + SQL migrations)
         ├── Redis 7       (Bull queues + Socket.IO Redis adapter + analytics cache)
         └── Stellar Soroban RPC (Protocol 30 + IPFS/Pinata)
```

---

## 📦 Module Reference

| Module | Directory | Responsibility |
|---|---|---|
| **Auth** | `src/modules/auth` | Stellar wallet challenge-response (`POST /auth/challenge`, `login`, `register`, `refresh`) |
| **Users** | `src/modules/users` | User profiles, KYC eligibility counts, role management (`buyer`, `farmer`, `developer`, `oracle`, `admin`) |
| **Projects** | `src/modules/projects` | Watershed project lifecycle (`draft` → `registered` → `baseline` → `active` → `completed`), soft deletes |
| **Sensors** | `src/modules/sensors` | IoT device registration, API key hashing, Ed25519 reading verification, batching, staleness alerts |
| **Oracle** | `src/modules/oracle` | WRI VWBA v2.0 `CreditScoringService`, `OracleSchedulerService` cron, `OracleProcessor` Bull worker |
| **Credits** | `src/modules/credits` | On-chain SEP-41 stats, non-custodial `prepareRetirement` / `submitSignedRetirement`, IPFS certificate pinning, public `verifyCertificate` |
| **Governance** | `src/modules/governance` | Proposals, voting, quorum evaluation, scheduled config changes |
| **Stellar** | `src/modules/stellar` | `@stellar/stellar-sdk@17.5.0` `rpc.Server` client, generated WASM bindings, XDR builders |
| **Indexer** | `src/modules/indexer` | Durable ledger-cursor event polling and idempotent DB synchronization |
| **Analytics** | `src/modules/analytics` | Overview stats, credit issuance/retirement time series |
| **Notifications** | `src/modules/notifications` | Socket.IO gateway & SMTP email alerts |
| **Health** | `src/modules/health` | `GET /api/v1/health` (DB, Redis, Soroban indexer lag) |

---

## 🗄️ Database Schema

Managed via sequential SQL migrations in `src/migrations/` (`001` through `021`):
- `users` & `user_audit_log`
- `projects` (with `credit_token_address`, `contract_id`, `deleted_at` soft delete)
- `sensor_devices`, `sensor_readings` (with replay-protection uniqueness), `reading_batches`
- `oracle_submissions`, `oracle_schedule_state`
- `retirements` (with `tx_hash`, `certificate_ipfs_uri`, keyset pagination index)
- `proposals`, `proposal_votes`, `governance_config` (singleton row), `governance_config_changes`
- `indexer_cursor`

---

## 📡 API Reference

Base prefix: `/api/v1` (Swagger UI available at `/api/docs` in development).

| Endpoint | Auth | Description |
|---|---|---|
| `POST /auth/challenge` | Public | Request Ed25519 login challenge for a Stellar wallet |
| `POST /auth/login` | Public | Verify signed challenge and issue JWT + refresh token |
| `GET /projects` | Public | List watershed restoration projects (keyset paginated) |
| `POST /projects` | Bearer | Create a new watershed project |
| `POST /projects/:id/register-on-chain` | Bearer | Register project on `project_registry`, deploy SEP-41 `credit_token`, persist `contractId` & `creditTokenAddress` |
| `POST /sensors/readings` | Device Key | Ingest Ed25519-signed IoT sensor reading |
| `POST /oracle/trigger` | Admin/Oracle | Run VWBA v2.0 MRV assessment and queue `mrv_oracle` submission |
| `POST /oracle/rounds/open` | Admin/Oracle/Verifier | Open a new VWBA v2.0 commit-reveal MRV round on-chain |
| `POST /oracle/rounds/:roundId/commit` | Admin/Oracle/Verifier | Compute VWBA assessment, persist salt, and commit SHA-256 hash on-chain |
| `POST /oracle/rounds/:roundId/begin-reveal` | Admin/Oracle/Verifier | Transition an MRV round from `Commit` to `Reveal` phase |
| `POST /oracle/rounds/:roundId/reveal` | Admin/Oracle/Verifier | Reveal committed VWBA claim and persisted salt on-chain |
| `POST /oracle/rounds/:roundId/finalize` | Admin/Oracle/Verifier | Finalize an MRV round after its challenge window expires |
| `GET /oracle/rounds/:projectId/:roundId` | Public | Fetch on-chain state for an MRV reporting round |
| `GET /credits` | Bearer | Global credit overview combining DB & live SEP-41 `total_supply`/`total_retired` |
| `GET /credits/projects/:projectId` | Bearer | Project-level SEP-41 balances, supply, and retirement history |
| `POST /credits/retire/prepare` | Bearer | Validate SEP-41 balance and return unsigned `retire()` Soroban XDR + `networkPassphrase` |
| `POST /credits/retire/submit` | Bearer | Broadcast wallet-signed retirement XDR, confirm record, and best-effort pin IPFS certificate |
| `GET /credits/certificates/:id/verify` | **Public** | Verify a Water Stewardship Certificate by UUID or Stellar tx hash |
| `GET /credits/total-retired` | Public | Global retired credit total |
| `GET /governance/proposals` | Public | List governance proposals |
| `POST /governance/proposals/:id/vote/prepare` | Admin/Verifier | Prepare unsigned Soroban `vote()` XDR (`{ vote: 'for' | 'against' }` or `{ approve: boolean }`) |
| `POST /governance/proposals/:id/vote/submit` | Admin/Verifier | Broadcast wallet-signed governance vote XDR and record vote |
| `GET /analytics/oracle-nodes` | Public | Oracle node health metrics aggregated from PostgreSQL submissions |
| `GET /analytics/oracle-metrics/timeseries` | Public | Daily oracle submission volume, latency, and uptime telemetry |
| `GET /analytics/oracle-submissions` | Public | Paginated oracle submission history for analytics |
| `GET /analytics/oracle-anomalies` | Public | Active anomaly alerts derived from oracle node telemetry |
| `GET /health` | Public | API, PostgreSQL, Redis, and Soroban event indexer lag health |

---

## ⚡ Queue Architecture

Powered by **Bull** (`@nestjs/bull`) backed by Redis:
- `sensor-ingestion`: Validates and batches incoming IoT readings.
- `oracle-submit`: Runs `OracleProcessor` (`concurrency: 1`) with config snapshots and nonce reconciliation.
- `retirements`: Runs post-confirmation IPFS Stewardship Certificate pinning and user notifications.

---

## ⭐ Stellar Integration

- **SDK:** `@stellar/stellar-sdk@17.5.0` (`rpc.Server`, `Horizon.Server`, `TransactionBuilder`, `Contract`).
- **Typed Contract Bindings:** Auto-generated into `src/modules/stellar/bindings/{credit_token,project_registry,mrv_oracle,retirement_registry,governance}/`.
- **7-Decimal SEP-41 Stroops:** `StellarService.toStroops()` / `fromStroops()` convert cleanly between human m³ credits and on-chain `i128` stroops (`10_000_000` = `1 m³`).

---

## 🔌 WebSocket Events

Socket.IO namespace `/notifications` (authenticated via JWT query handshake, backed by `@socket.io/redis-adapter` with graceful in-memory fallback):
- `sensor:reading` — Live validated reading for subscribed project rooms
- `sensor:alert` — Threshold breach or staleness alert
- `credit:minted` / `credit:retired` — Indexed on-chain credit events

---

## 🔐 Authentication Flow

1. Client calls `POST /api/v1/auth/challenge` with `{ wallet: "G..." }`.
2. Backend stores a short-lived nonce challenge in Redis.
3. User signs the challenge with their Stellar wallet (Freighter, LOBSTR, xBull).
4. Client calls `POST /api/v1/auth/login` (or `/register`), backend verifies the Ed25519 signature via `Keypair.fromPublicKey(wallet).verify(...)` and issues JWT + refresh tokens.

---

## 🔧 Environment Configuration

Pre-configured in [.env.example](.env.example) for Protocol 30 Testnet:

```env
STELLAR_NETWORK=testnet
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
STELLAR_RPC_URL=https://soroban-testnet.stellar.org
STELLAR_PASSPHRASE=Test SDF Network ; September 2015

CONTRACT_PROJECT_REGISTRY=CDFP677Y43UZOPAWTLY5CDR7X44PITJESAAIQRV3MUH3C4HPIRODWQ6I
CONTRACT_MRV_ORACLE=CDY2Q4I27MHWWN4754KILYKTEJWKIVOOZPIYLOX6KFFVWQJP722BFTEX
CONTRACT_RETIREMENT_REGISTRY=CDDQB2KQ5DH455FNLIR3BK35A244JDK5DWO2RQCNU5H5Q4PJDSCXP2GO
CONTRACT_GOVERNANCE=CAOLTCDKPCTZCIHCHGVOPPFKL3KBBIOTSYVWZTOYRAYCSXKPSOJZXO63
```

---

## 🚢 Deployment & Local Setup

```bash
cp .env.example .env
npm install

# Run database migrations
npm run migration:run

# Build NestJS application
npm run build

# Start development server
npm run start:dev
```

### Regenerating Contract Bindings

```bash
for c in credit_token project_registry mrv_oracle retirement_registry governance; do
  npx stellar-sdk generate \
    --wasm "../water-credits-contracts/target/wasms/${c}.wasm" \
    --output-dir "src/modules/stellar/bindings/${c}" \
    --overwrite
done
```

---

## 🧪 Testing Strategy

```bash
# Run full Jest unit test suite (47 suites, 671 tests)
npm test

# Run E2E tests (requires Postgres + Redis)
npm run test:e2e

# Lint & Prettier format check
npm run lint
npm run format
```

---

## 🛡️ Security

| Area | Implementation |
|---|---|
| **Authentication** | Stellar Ed25519 wallet challenge-response + JWT |
| **Authorization** | Role-based guards (`@Roles('admin')`, `@Public()`) |
| **Non-Custodial Signing** | User `retire()` & `vote()` XDRs signed client-side only |
| **Rate Limiting & Headers** | `@nestjs/throttler`, `helmet`, strict CORS whitelist |
| **Validation & SQL** | `class-validator` DTOs + TypeORM parameterized queries |
| **Device Auth** | Hashed device API keys + Ed25519 reading signatures + replay protection |

See [SECURITY.md](SECURITY.md) for responsible disclosure.

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 📬 Contact

| Channel | Details |
|---|---|
| **GitHub Issues** | [water-credits-backend/issues](https://github.com/water-credits/water-credits-backend/issues) |
| **Telegram** | [@Escelit](https://t.me/Escelit) |
| **Email** | [ogazipromise81@gmail.com](mailto:ogazipromise81@gmail.com) |
| **Security vulnerabilities** | See [SECURITY.md](SECURITY.md) |

---

## 📄 License

MIT — see [LICENSE](LICENSE).
