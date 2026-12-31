# Deployment guide

## Local development
Every command below was run and verified on 2026-12-02 (Ubuntu 24.04, Node 22.23, pnpm 10.28).

**Prerequisites:** Node.js ≥ 22.12 (24 recommended, see `.nvmrc`), pnpm 10.28 (`npm install -g pnpm@10.28.0`), and PostgreSQL 16+ with pgvector.

1. **Database.** On Debian/Ubuntu, run `./scripts/dev-db.sh`. It's idempotent: it installs PostgreSQL 16 + pgvector if missing, starts the cluster, creates role `omniop` and databases `omniop_dev` / `omniop_test`, and prints the connection strings. Elsewhere, install PostgreSQL with pgvector, create the same role and databases, and run `CREATE EXTENSION vector;` in each as a superuser.
2. **Environment.** Create `.env` in the repository root (git-ignored) with at least `NODE_ENV=development` and `DATABASE_URL=<the omniop_dev URL printed by dev-db.sh>`. Development conveniences (a fixed auth secret, the development mailbox) apply only when `NODE_ENV` is explicitly `development` or `test`; anywhere else `BETTER_AUTH_SECRET` is required and email is off until a provider is configured. All variables are documented in `.env.example`; everything except `DATABASE_URL` has a safe default.
3. **Install:** `pnpm install`
4. **Migrate:** `DATABASE_URL=<omniop_dev URL> pnpm db:migrate`
5. **Run everything:** `pnpm dev` starts the web app (http://localhost:3000), the API (http://localhost:4000) and the worker, each reloading on change. The web app proxies `/api/*` to the API.
6. **Sign in locally.** Put your address in `ADMIN_EMAILS` in `.env`, open http://localhost:3000/sign-in and ask for a code. Locally, emails are not sent: they stay in the development mailbox, readable at http://localhost:3000/api/v1/dev/mailbox?to=<your email>. Admins can invite others from http://localhost:3000/admin.

After the development container restarts, run `./scripts/dev-db.sh` again: local PostgreSQL does not start on its own (KI-16).

### Checks
| Command | What it does | Needs |
|---|---|---|
| `pnpm check` | Lint, typecheck, unit tests | nothing |
| `DATABASE_URL=<omniop_test URL> pnpm test:integration` | Database, API and worker against real PostgreSQL. **Wipes and re-migrates the database**; refuses any database whose name does not end in `_test` | test DB |
| `pnpm build` | Production builds of API, worker and web | nothing |
| `DATABASE_URL=<omniop_test URL> pnpm test:e2e` | Playwright against production builds; signs in through the development mailbox | `pnpm build` first and a migrated test DB (run the integration tests, or `pnpm db:migrate` with the test URL); Chromium (`pnpm exec playwright install chromium` outside this dev container) |
| `E2E_BROWSERS=firefox DATABASE_URL=<omniop_test URL> pnpm test:e2e` | The same suite in Firefox (`webkit` for Safari's engine). One browser per run: the suite changes shared state, and each run's setup restores it. CI runs all three | `pnpm exec playwright install firefox webkit` |

### Health endpoints
- `GET /v1/health`: liveness (process up).
- `GET /v1/health/ready`: readiness (database and pgvector reachable); 503 with the failing check named when not ready.
- `GET /v1/openapi.json`: the API's OpenAPI document.

### Accounts
- `GET /v1/sign-in-methods`: which ways of signing in work (email codes, Google, GitHub).
- Sign-in lives under `/api/v1/auth/*` on the web origin (Better Auth, proxied to the API's `/v1/auth/*`).
- `GET /v1/dev/mailbox?to=`: development and tests only; it does not exist in production.

### Model registry
- **Daily ingestion:** the worker fetches every catalog source on `REGISTRY_INGEST_CRON` (default `17 3 * * *`, UTC) and records each run, including failures, on `/admin/registry`. Sources: models.dev and LiteLLM (both MIT, see ADR-029). No API key is needed.
- **On demand:** `pnpm registry:ingest` runs one ingestion now against `DATABASE_URL` (it needs no app secrets). `--source <id>` limits it to one source; `--file <id>=<path>` reads a saved copy instead of fetching (offline work, reproducing a run). Example: `pnpm registry:ingest --file models-dev=$PWD/packages/registry/fixtures/models-dev.json`.
- A live run over both sources takes about 5 seconds and writes ~52k values the first time; later runs only add what changed.
- **Current values** (what the explorer filters on) are refreshed by every run and every dispute resolution. After adding a registry field or restoring a database, rebuild them with `pnpm registry:refresh` (about 5 s for ~10k models).
- **Disagreements** between sources are listed on `/admin/registry`; an admin settles one with the value from the provider's official page and its https link.
- `GET /v1/registry/offerings?q=&provider=` (signed in) returns offerings with every value's status, sources and dates.
- End-to-end tests empty the registry tables of the `*_test` database and seed them from the committed fixtures (`pnpm --filter @omniop/db reset-registry:test` refuses any other database).

### AI chat and the spend guard
- **`GEMINI_API_KEY`** enables chat (Google Gemini through the official SDK). Without it, chat says AI is unavailable. It lives only in the API's environment, never in the web app. In this cloud development container the key is injected by the network proxy: set `GEMINI_API_KEY` to any placeholder and run the API with `NODE_USE_ENV_PROXY=1` (KI-37).
- **`AI_CHAT_MODEL`** (default `google/gemini-3.5-flash-lite`) is the model chat uses, named as in the registry. It must have registry input and output prices, or every call is refused as unpriced. Keep the registry ingested (see above).
- **Limits:** `AI_MONTHLY_HARD_LIMIT_USD` (default 10, whole Omniop, UTC month), `AI_USER_DAILY_LIMIT_USD` (default 0.50 per person per UTC day), `AI_CHAT_DAILY_MESSAGES` (default 200) and `AI_EXTRACTION_DAILY` (project analyses per person per day, default 30). Every call reserves its worst case first, so the cap is never passed.
- **Pause switch:** `/admin` shows this month's spend against the cap and a switch that stops every AI call at once, for everyone, until turned back on.
- **Development without spending:** `AI_PROVIDER=fake` answers "You said: …" word by word (development and tests only; refused in production). The end-to-end tests use it.
- **Live provider test (opt-in, tiny spend):** `LIVE_PROVIDER_TESTS=1 GEMINI_API_KEY=… pnpm exec vitest run --project unit packages/providers/src/gemini.live.test.ts`.
- **Live evaluations go through the spend guard (KI-45):** the extraction evaluation (`packages/intelligence/src/extract.live.test.ts`) and the ProofLab live check also need `DATABASE_URL` pointing at a database with the registry ingested (usually `omniop_dev`). Each call reserves its worst case like an app call, as workflow `evaluation` with no person attached: it counts toward `AI_MONTHLY_HARD_LIMIT_USD`, is limited to `AI_EVALUATION_DAILY` calls a day (default 200), and its exact cost is in the ledger and on `/admin`. Example: `LIVE_PROVIDER_TESTS=1 GEMINI_API_KEY=… DATABASE_URL=<omniop_dev URL> pnpm exec vitest run --project unit packages/intelligence/src/extract.live.test.ts`. The single adapter check above stays outside the guard (one call, under USD 0.0001), because the provider package cannot depend on the guard.

### ProofLab (people's own keys)
- **`KEY_ENCRYPTION_KEY`** (required by the API in production; it refuses to start without it): 32 random bytes in base64. Let the host generate it (Render: `generateValue: true` in a Blueprint makes "a base64-encoded 256-bit value", exactly this format) or run `openssl rand -base64 32` on your own computer. Never paste it into chat, email or the repository. Keep a backup copy in a password manager: losing it makes stored keys unreadable and people would add them again. The worker does not need it. Admins see "can be stored" or "cannot be stored" on the System panel, never the key.
- **Rotating the key** (if it may have leaked, or as routine; ADR-044):
  1. Generate a new key. Set it as `KEY_ENCRYPTION_KEY` and move the old one to `KEY_ENCRYPTION_KEY_PREVIOUS` (comma-separated if there are several). Restart the API: stored keys keep working, new ones use the new key.
  2. Run `pnpm vault:rewrap` (in the production image: `node dist/rewrap-keys.js`). It prints counts only and moves every stored key onto the new key; it is safe to run again.
  3. When it says every stored key uses the current key, remove `KEY_ENCRYPTION_KEY_PREVIOUS` and restart. If it reports keys that could not be opened, keep the old keys set and check none is missing.
- Runs execute in an API process that holds a lease on them, renewed before every call. When that process stops, it hands its runs back; if it crashes, the lease lapses within 3 minutes. Either way any API instance resumes the run at its first unfinished example (each instance checks every 5 seconds). Spend for a call is recorded before the call, so a crash can overstate a run's spend by at most one call, never let it pass its limit (KI-55). A cancel reaches a run on another instance before its next call. Calls go to the provider with the person's key, so they are billed to them, not to Omniop's cap.
- **Live check (opt-in, under USD 0.001, through the spend guard):** `LIVE_PROVIDER_TESTS=1 GEMINI_API_KEY=… DATABASE_URL=<omniop_dev URL> pnpm exec vitest run --project unit packages/prooflab/src/prooflab.live.test.ts`.

### Rate limits behind the web proxy
- Limits count per signed-in person; anonymous requests count per client address.
- **Shared counters:** in production the counters live in PostgreSQL (`rate_limits`, `RATE_LIMIT_STORE=postgres` by default), so the limits hold however many API instances run, for the API's own limits and for sign-in codes alike. That costs one small statement per request; expired windows are pruned automatically. If the counter cannot be reached the request is allowed and logged (an outage already fails readiness). Locally the default is `memory`.
- Set `TRUST_PROXY` on the API to the addresses of the web proxy (for example `loopback` when both run on one machine, or the private network range of the hosting provider) so the API reads the visitor's address from `X-Forwarded-For`. Leave it unset if the API is reachable directly: then forwarded addresses are ignored and cannot be spoofed.
- Set `CLIENT_IP_HEADER` when the host has several proxies and its edge always sets a header with the visitor's address (`cf-connecting-ip` on Render, already in `render.yaml`). Use it only where visitors cannot send that header themselves (KI-127).

## Continuous integration
`.github/workflows/ci.yml` runs on every push and pull request: lint, typecheck, unit tests, migrations, integration tests (PostgreSQL 17 + pgvector service), production builds, Playwright end-to-end tests, and a production dependency audit (high severity and above).

## Environments
| Environment | Purpose | Status |
|---|---|---|
| Local | Development and tests | Slice 0 |
| CI | Automated checks on every push | Slice 0 |
| Staging | Pre-release validation on managed hosting | Ready to provision: see `docs/operations/staging-plan.md` (about USD 21 a month; founder approval required first) |
| Production | Private beta for invited users | After staging validation and founder approval |

## Managed hosting (Render Blueprint, not yet provisioned)
- **How to launch:** the founder's step-by-step guide is [`docs/operations/launch-guide.md`](docs/operations/launch-guide.md).
- **Free setup (current `render.yaml`, ADR-047):** one free web service built from `deploy/free.Dockerfile` and started by `scripts/start-free.sh`: migrations, then the API on 127.0.0.1:4000 and the web app on `$PORT`; a minute later, and every six hours after that, the catalog is refreshed if older than 20 hours (`apps/worker/dist/refresh.js`). Sign-in by GitHub/Google; `AI_PROVIDER_TIER=free` switches the privacy copy. It sleeps after 15 idle minutes; on a paid instance it stays awake and still leaves an idle database alone (KI-131).
- **Paid setup (`docs/operations/render-paid.yaml`):** a public web service (`omniop-web`), a private API (`omniop-api`, reachable only from the web service) and a background worker (`omniop-worker`), all in Singapore, deploying when CI passes. Images come from `deploy/*.Dockerfile` (Render cannot pick a target in the root Dockerfile).
- **Database setup on deploy:** the API runs `node dist/migrate.js` and the worker `node dist/predeploy.js` (migrations, then a catalog refresh that never blocks the deploy) before starting.
- **Email:** `MAIL_TRANSPORT=resend` with `RESEND_API_KEY` and `MAIL_FROM` (a sender on a domain verified in Resend).
- **Sign-up:** `SIGNUP_MODE=open` lets anyone create an account; `invite` (default) keeps the private beta.
- **Database:** Neon PostgreSQL (with pgvector), Singapore region.

**No paid service is provisioned without an itemized monthly cost estimate approved by the founder.** The sourced estimate, approval checklist and runbook are in [`docs/operations/staging-plan.md`](docs/operations/staging-plan.md).

### Containers and smoke check
- `Dockerfile` targets: `api` (port 4000), `worker`, `web` (port 3000) and `migrate` (applies migrations, then exits). CI builds all four on every push. No secret is baked into an image.
- After any deploy: `scripts/smoke.sh <web-url> <api-url>` checks health, readiness, the web app, the web-to-API proxy and the security headers.

### Operating the beta
- `/admin` shows the System panel (database, catalog freshness, Stack Watch, running tests, open feedback, month's AI spend, request counts by route), People (suspend and restore), Feedback, invites and the AI pause switch.
- Plan limits are in `packages/contracts/src/plans.ts`; `AI_EXTRACTION_MODEL` routes project analysis to its own model.

## Accounts in production (before the first real sign-in)
Each item needs the founder; none costs money until an email provider is chosen.
1. **`BETTER_AUTH_SECRET`**: required in production (32+ characters, e.g. `openssl rand -base64 32`), stored in the API host's secret manager. Changing it signs everyone out.
2. **Email.** `MAIL_TRANSPORT` defaults to `disabled` in production: email sign-in then says it is unavailable, and invites show a link for the admin to pass on. Sending real email needs a provider (cost estimate and approval first, KI-22).
3. **Google and GitHub sign-in** (optional, free). Create an OAuth app with each provider and set the client ID and secret (`GOOGLE_*`, `GITHUB_*`). Callback URLs: `<WEB_ORIGIN>/api/v1/auth/callback/google` and `/github`. Not yet tested against the real providers (KI-24).
4. **`ADMIN_EMAILS`**: who may invite people. Admin rights come only from this list.
5. **`WEB_ORIGIN`**: the public origin of the web app (https in production). Sign-in requests from any other origin are refused.

## Secrets
- Secrets are never committed. `.env.example` lists variable names and descriptions only.
- Production secrets live in each host's secret manager. Provider keys stored by users are encrypted at rest (envelope encryption) and never returned to clients.

## Backups and rollback
To be defined with the production database choice (Neon point-in-time restore, migration rollback procedure) before staging.
