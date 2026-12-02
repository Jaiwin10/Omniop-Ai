# Deployment guide

## Local development
Every command below was run and verified on 2026-12-02 (Ubuntu 24.04, Node 22.23, pnpm 10.28).

**Prerequisites:** Node.js ≥ 22.12 (24 recommended, see `.nvmrc`), pnpm 10.28 (`npm install -g pnpm@10.28.0`), and PostgreSQL 16+ with pgvector.

1. **Database.** On Debian/Ubuntu, run `./scripts/dev-db.sh`. It's idempotent: it installs PostgreSQL 16 + pgvector if missing, starts the cluster, creates role `omniop` and databases `omniop_dev` / `omniop_test`, and prints the connection strings. Elsewhere, install PostgreSQL with pgvector, create the same role and databases, and run `CREATE EXTENSION vector;` in each as a superuser.
2. **Environment.** Create `.env` in the repository root (git-ignored) with at least `DATABASE_URL=<the omniop_dev URL printed by dev-db.sh>`. All variables are documented in `.env.example`; everything except `DATABASE_URL` has a safe default.
3. **Install:** `pnpm install`
4. **Migrate:** `DATABASE_URL=<omniop_dev URL> pnpm db:migrate`
5. **Run everything:** `pnpm dev` starts the web app (http://localhost:3000), the API (http://localhost:4000) and the worker, each reloading on change. The web app proxies `/api/*` to the API.

### Checks
| Command | What it does | Needs |
|---|---|---|
| `pnpm check` | Lint, typecheck, unit tests | nothing |
| `DATABASE_URL=<omniop_test URL> pnpm test:integration` | Database, API and worker against real PostgreSQL | migrated test DB |
| `pnpm build` | Production builds of API, worker and web | nothing |
| `DATABASE_URL=<omniop_dev URL> pnpm test:e2e` | Playwright against production builds | `pnpm build` first; Chromium (`pnpm exec playwright install chromium` outside this dev container) |

### Health endpoints
- `GET /v1/health`: liveness (process up).
- `GET /v1/health/ready`: readiness (database and pgvector reachable); 503 with the failing check named when not ready.
- `GET /v1/openapi.json`: the API's OpenAPI document.

## Continuous integration
`.github/workflows/ci.yml` runs on every push and pull request: lint, typecheck, unit tests, migrations, integration tests (PostgreSQL 17 + pgvector service), production builds, Playwright end-to-end tests, and a production dependency audit (high severity and above).

## Environments
| Environment | Purpose | Status |
|---|---|---|
| Local | Development and tests | Slice 0 |
| CI | Automated checks on every push | Slice 0 |
| Staging | Pre-release validation on managed hosting | Slice 13 (cost approval required first) |
| Production | Private beta for invited users | After staging validation and founder approval |

## Managed hosting plan (not yet provisioned)
- **Web:** Vercel.
- **API and worker:** a managed container host: Render, Railway or Fly, chosen on value.
- **Database:** Neon PostgreSQL (with pgvector).

**No paid service is provisioned without an itemized monthly cost estimate approved by the founder.** The estimate will be added here before staging is created.

## Secrets
- Secrets are never committed. `.env.example` lists variable names and descriptions only.
- Production secrets live in each host's secret manager. Provider keys stored by users are encrypted at rest (envelope encryption) and never returned to clients.

## Backups and rollback
To be defined with the production database choice (Neon point-in-time restore, migration rollback procedure) before staging.
