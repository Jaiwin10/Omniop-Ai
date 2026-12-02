# Slice 0: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, tested monorepo foundation: shared config, logging and contracts; PostgreSQL with migrations; health-checked API, worker and web shells; local database setup; CI on every push.

**Architecture:** pnpm + Turborepo monorepo. Internal packages export TypeScript source (`@omniop/*`, "just-in-time" packages); Node deployables (API, worker) are bundled with tsup, the web app transpiles packages via Next.js. One root Vitest config with `unit` and `integration` projects. PostgreSQL is the only stateful service (data + pg-boss queue).

**Tech Stack:** Node ≥22.12 (CI: 24) · pnpm 10.28.0 · TypeScript 6.0.3 · Turborepo 2.11.13 · Biome 2.6.9 · Vitest 5.1.2 · Fastify 5.12.8 · Zod 4.6.7 · Drizzle ORM 0.45.4 / drizzle-kit 0.31.11 · pg 8.23.1 · pg-boss 12.40.1 · pino 10.4.0 · Next.js 16.4.6 · React 19.3.1 · Playwright 1.63.0 · tsup 9.0.0 · tsx 4.23.15

**Spec:** `docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md` (§7 system design, §9 slice table) and `DECISIONS.md` (ADR-002, 005, 006, 009, 010, 014–016).

## Global Constraints
- `package.json` root: `"private": true`, `"packageManager": "pnpm@10.28.0"`, `"engines": { "node": ">=22.12" }`; `.nvmrc` = `24`.
- TypeScript **exactly `6.0.3`** everywhere (ADR-009). `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `isolatedModules` on.
- All packages ESM (`"type": "module"`), scope `@omniop/`, internal exports point at `./src/index.ts`.
- Exact dependency versions as listed in Tech Stack (no `^` for runtime dependencies in apps/packages; dev tooling may use exact pins too).
- Environment variable names (exact): `NODE_ENV`, `LOG_LEVEL`, `DATABASE_URL`, `API_HOST`, `API_PORT`, `API_INTERNAL_URL`, `WEB_ORIGIN`, `AI_MONTHLY_HARD_LIMIT_USD` (default `10`), `RATE_LIMIT_MAX` (default `300`), `RATE_LIMIT_WINDOW_MS` (default `60000`), `READINESS_TIMEOUT_MS` (default `2000`), `WORKER_HEARTBEAT_CRON` (default `*/5 * * * *`).
- `.env.example` lists names and descriptions only: no values, no secrets.
- Ports: web `3000`, API `4000`. API routes: `GET /v1/health`, `GET /v1/health/ready`, `GET /v1/openapi.json`.
- API error body everywhere: `{ "error": { "code": string, "message": string, "requestId": string } }`.
- Never log secrets, provider keys, cookies, authorization headers or connection-string passwords.
- Commits: conventional prefixes (`feat:`, `test:`, `chore:`, `ci:`, `docs:`) ending with the session attribution trailer; push to `origin slice/0-foundation` after every task.

## Review Focus
1. **Missing or invalid environment variables** → process fails fast with a message naming each bad variable and never echoing its value (Task 1 test `rejects invalid values without echoing them`).
2. **Database down or hanging** → liveness stays 200; readiness answers 503 within `READINESS_TIMEOUT_MS` naming the failing check, with no internal error text (Task 5 tests `readiness fails fast when a check hangs`, `readiness hides internal error messages`).
3. **Secrets leaking into logs or error responses** → redacted (Task 2 test `redacts secrets`; Task 5 test `hides error details in production`).
4. **Migrations run twice / by two processes** → idempotent (Task 4 integration test `migrations are idempotent`).
5. **API unreachable from the web app** → page renders "API: unreachable" instead of failing (Task 7 test `reports unreachable when fetch rejects`).

---

### Task 1: Workspace tooling and `@omniop/config`

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `vitest.config.ts`, `.gitignore`, `.editorconfig`, `.nvmrc`, `.env.example`
- Create: `packages/config/package.json`, `packages/config/tsconfig.json`, `packages/config/src/env.ts`, `packages/config/src/index.ts`
- Test: `packages/config/src/env.test.ts`

**Interfaces:**
- Produces: `loadServerEnv(source?: Record<string, string | undefined>): ServerEnv` (defaults to `process.env`); `type ServerEnv = { nodeEnv: 'development' | 'test' | 'production'; logLevel: 'fatal'|'error'|'warn'|'info'|'debug'|'trace'|'silent'; databaseUrl: string; apiHost: string; apiPort: number; webOrigin: string; aiMonthlyHardLimitUsd: string; rateLimitMax: number; rateLimitWindowMs: number; readinessTimeoutMs: number; workerHeartbeatCron: string }`; `class EnvValidationError extends Error { readonly issues: { variable: string; problem: string }[] }`.

- [x] **Step 1: Root configuration.** Root scripts: `"dev": "turbo run dev"`, `"build": "turbo run build"`, `"typecheck": "turbo run typecheck"`, `"lint": "biome ci ."`, `"format": "biome format --write ."`, `"test": "vitest run --project unit"`, `"test:integration": "vitest run --project integration"`, `"test:e2e": "playwright test"`, `"db:migrate": "pnpm --filter @omniop/db migrate"`, `"check": "pnpm lint && pnpm typecheck && pnpm test"`. `pnpm-workspace.yaml`: `apps/*`, `packages/*`. `turbo.json` tasks: `build` (`dependsOn: ["^build"]`, outputs `dist/**`, `.next/**` excluding `.next/cache/**`), `typecheck` (`dependsOn: ["^typecheck"]`), `dev` (`cache: false`, `persistent: true`). `biome.json`: recommended linter rules incl. a11y, formatter 2 spaces, line width 100, single quotes, ignore `dist`, `.next`, `coverage`, `**/migrations/meta`. `vitest.config.ts`: two projects: `unit` (include `{apps,packages}/*/src/**/*.test.{ts,tsx}` and `apps/web/lib/**/*.test.ts`, exclude `**/*.integration.test.ts`), `integration` (include `{apps,packages}/*/src/**/*.integration.test.ts`, `fileParallelism: false`).
- [x] **Step 2: Write the failing tests** in `env.test.ts`:
  - `applies defaults`: given only `DATABASE_URL=postgres://u:p@localhost:5432/db` → `apiPort === 4000`, `aiMonthlyHardLimitUsd === '10'`, `readinessTimeoutMs === 2000`, `workerHeartbeatCron === '*/5 * * * *'`, `nodeEnv === 'development'`.
  - `requires DATABASE_URL`: empty source → throws `EnvValidationError` whose `issues` contain `{ variable: 'DATABASE_URL' }`.
  - `rejects invalid values without echoing them`: `DATABASE_URL='mysql://user:SuperSecret123@h/db'`, `AI_MONTHLY_HARD_LIMIT_USD='-5'`, `API_PORT='70000'` → issues name all three variables; `error.message` does not contain `SuperSecret123`.
  - `accepts a decimal spending cap`: `AI_MONTHLY_HARD_LIMIT_USD='12.50'` → `'12.50'`; `'abc'` → throws.
- [x] **Step 3: Run and confirm failure:** `pnpm install && pnpm test` → FAIL (`loadServerEnv` not found).
- [x] **Step 4: Implement `loadServerEnv`** with a Zod 4 object schema; `DATABASE_URL` must start with `postgres://` or `postgresql://`; spending cap matches `^\d+(\.\d{1,2})?$`; issues report the variable name and a value-free problem text.
- [x] **Step 5: Verify:** `pnpm test` → PASS; `pnpm lint` and `pnpm typecheck` → exit 0.
- [x] **Step 6: Commit and push** (`chore: workspace tooling` + `feat(config): validated server environment`).

### Task 2: `@omniop/observability`, redacting logger

**Files:**
- Create: `packages/observability/{package.json,tsconfig.json}`, `packages/observability/src/logger.ts`, `packages/observability/src/index.ts`
- Test: `packages/observability/src/logger.test.ts`

**Interfaces:**
- Produces: `createLogger(options: { name: string; level?: string; destination?: pino.DestinationStream }): Logger` (pino); `redactConnectionString(url: string): string`; `REDACT_PATHS: readonly string[]`.

- [x] **Step 1: Failing tests:**
  - `redacts secrets`: log `{ apiKey: 'k1', password: 'p1', token: 't1', headers: { authorization: 'Bearer x', cookie: 'c=1' }, nested: { secret: 's1' } }` into an in-memory destination → output contains none of `k1`, `p1`, `t1`, `Bearer x`, `c=1`, `s1`, and contains `[redacted]`.
  - `masks connection-string passwords`: `redactConnectionString('postgres://omniop:hunter2@db:5432/x')` → `'postgres://omniop:***@db:5432/x'`; a URL without a password is returned unchanged.
  - `includes service name`: output JSON has `service: <name>`.
- [x] **Step 2: Run** `pnpm test` → FAIL.
- [x] **Step 3: Implement** with pino `redact: { paths: REDACT_PATHS, censor: '[redacted]' }` covering `*.apiKey`, `*.api_key`, `*.password`, `*.token`, `*.secret`, `*.authorization`, `*.cookie`, `*.headers.authorization`, `*.headers.cookie`, `req.headers.authorization`, `req.headers.cookie` and the top-level equivalents; `base: { service: name }`; ISO timestamps.
- [x] **Step 4: Verify** `pnpm test` → PASS. **Step 5: Commit & push** (`feat(observability): redacting structured logger`).

### Task 3: `@omniop/contracts`, health and error schemas

**Files:**
- Create: `packages/contracts/{package.json,tsconfig.json}`, `packages/contracts/src/health.ts`, `packages/contracts/src/errors.ts`, `packages/contracts/src/index.ts`
- Test: `packages/contracts/src/contracts.test.ts`

**Interfaces:**
- Produces (Zod schemas + inferred types): `CheckResult = { status: 'pass' | 'fail'; latencyMs: number; detail?: string }`; `LivenessResponse = { status: 'ok'; service: string; version: string; time: string /* ISO 8601 */ }`; `ReadinessResponse = { status: 'ready' | 'not_ready'; checks: Record<string, CheckResult> }`; `ApiErrorBody = { error: { code: string; message: string; requestId: string } }`.

- [x] **Step 1: Failing tests:** valid samples parse; `LivenessResponse` rejects a non-ISO `time`; `ReadinessResponse` rejects `status: 'ok'`; `ApiErrorBody` requires `requestId`.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Verify** → PASS. **Step 5: Commit & push** (`feat(contracts): health and error contracts`).

### Task 4: Local PostgreSQL and `@omniop/db`

**Files:**
- Create: `scripts/dev-db.sh`
- Create: `packages/db/{package.json,tsconfig.json,drizzle.config.ts}`, `packages/db/src/client.ts`, `packages/db/src/health.ts`, `packages/db/src/migrate.ts`, `packages/db/src/migrate-cli.ts`, `packages/db/src/schema/index.ts`, `packages/db/src/index.ts`, `packages/db/migrations/0000_extensions.sql` (+ drizzle `meta/_journal.json`)
- Test: `packages/db/src/db.integration.test.ts`, `packages/db/src/health.test.ts`

**Interfaces:**
- Consumes: `CheckResult` (Task 3).
- Produces: `createDatabase(databaseUrl: string, options?: { max?: number }): { db: NodePgDatabase; pool: pg.Pool; close(): Promise<void> }`; `checkDatabase(pool: Queryable): Promise<CheckResult>`; `checkVectorExtension(pool: Queryable): Promise<CheckResult>` (detail = installed pgvector version); `runMigrations(databaseUrl: string): Promise<void>`; `type Queryable = { query(sql: string): Promise<{ rows: unknown[] }> }`.

- [x] **Step 1: `scripts/dev-db.sh`** (idempotent): installs `postgresql-16` and `postgresql-16-pgvector` if absent, starts the cluster, creates role `omniop` (local-only password `omniop`) and databases `omniop_dev`, `omniop_test`, prints the two `DATABASE_URL`s. Run it; expect both URLs printed and `psql` reachable.
- [x] **Step 2: Failing unit tests** (`health.test.ts`, fake `Queryable`): `checkDatabase` → `pass` with numeric `latencyMs` when query resolves; `fail` with `detail: 'query failed'` (not the raw error) when it rejects. `checkVectorExtension` → `fail` with `detail: 'pgvector not installed'` on zero rows.
- [x] **Step 3: Failing integration tests** (`db.integration.test.ts`, uses `DATABASE_URL` from env, skipped with a clear message when unset): `migrations are idempotent` (run `runMigrations` twice, no error); `vector extension available after migration` (`checkVectorExtension` → `pass`, detail matches `/^\d+\.\d+/`); `database check passes`.
- [x] **Step 4: Run** `pnpm test` and `DATABASE_URL=… pnpm test:integration` → both FAIL.
- [x] **Step 5: Implement.** Migration `0000_extensions.sql`: `CREATE EXTENSION IF NOT EXISTS vector;`. `runMigrations` uses `drizzle-orm/node-postgres/migrator` with `migrationsFolder` resolved relative to the package. Package script `"migrate": "tsx src/migrate-cli.ts"` (reads `DATABASE_URL` via `loadServerEnv`, logs target with `redactConnectionString`).
- [x] **Step 6: Verify:** `pnpm test` → PASS; `pnpm db:migrate` → exit 0; `pnpm test:integration` → PASS.
- [x] **Step 7: Commit & push** (`feat(db): postgres client, health checks and migrations`).

### Task 5: `apps/api`, Fastify shell

**Files:**
- Create: `apps/api/{package.json,tsconfig.json,tsup.config.ts}`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/routes/health.ts`, `apps/api/src/plugins/errors.ts`, `apps/api/src/plugins/request-id.ts`, `apps/api/src/readiness.ts`
- Test: `apps/api/src/app.test.ts`, `apps/api/src/app.integration.test.ts`

**Interfaces:**
- Consumes: `ServerEnv` (Task 1), `createLogger` (Task 2), contracts (Task 3), `createDatabase`/`checkDatabase`/`checkVectorExtension` (Task 4).
- Produces: `buildApp(deps: AppDeps): Promise<FastifyInstance>`; `type AppDeps = { env: ServerEnv; logger?: Logger; version: string; readinessChecks: Record<string, () => Promise<CheckResult>> }`; `runReadiness(checks, timeoutMs): Promise<ReadinessResponse>`.

- [x] **Step 1: Failing tests** (`app.inject`, fake checks):
  - `liveness`: `GET /v1/health` → 200, body parses as `LivenessResponse`, `service === 'api'`.
  - `request ids`: response has `x-request-id`; a valid incoming `x-request-id: abc12345-req` is echoed; an invalid one (`'<script>'`) is replaced.
  - `readiness passes`: all checks `pass` → 200 `status: 'ready'`.
  - `readiness hides internal error messages`: a check that rejects with `Error('password authentication failed for user x')` → 503, `checks.<name>.status === 'fail'`, response text does not contain `password authentication`.
  - `readiness fails fast when a check hangs`: a never-resolving check with `readinessTimeoutMs: 50` → 503 within 500 ms, `detail: 'timed out'`.
  - `not found uses error contract`: `GET /nope` → 404, body parses as `ApiErrorBody`, `requestId` equals the `x-request-id` header.
  - `hides error details in production`: route that throws `Error('db exploded')` with `nodeEnv: 'production'` → 500, message `'Internal server error'`, no `db exploded`, no `stack`.
  - `security headers`: `x-content-type-options: nosniff` present; no `x-powered-by`.
  - `rate limits`: with `rateLimitMax: 2`, the third request → 429 using `ApiErrorBody` with code `rate_limited`.
  - `serves OpenAPI`: `GET /v1/openapi.json` → 200, `paths['/v1/health']` defined.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement.** Fastify with `genReqId` (accept `^[A-Za-z0-9_-]{8,128}$`, else `randomUUID()`), `@fastify/helmet`, `@fastify/rate-limit` (`max`, `timeWindow` from env, `errorResponseBuilder` → `ApiErrorBody`), `fastify-type-provider-zod` validator/serializer compilers, `@fastify/swagger` exposing `/v1/openapi.json`; error handler maps validation errors to 400 `invalid_request`, others to 500 `internal_error` (message hidden when `nodeEnv === 'production'`); `runReadiness` races each check against `timeoutMs`, catching rejections into `{ status: 'fail', detail: 'check failed' | 'timed out' }`.
- [x] **Step 4: `server.ts`:** loads env, logger, database; readiness checks `database` and `vectorExtension`; listens on `API_HOST:API_PORT`; on `SIGTERM`/`SIGINT` closes Fastify then the pool and exits 0.
- [x] **Step 5: Integration test** (`app.integration.test.ts`): real database checks → `GET /v1/health/ready` → 200.
- [x] **Step 6: Verify:** `pnpm test`, `pnpm test:integration` → PASS; `pnpm --filter @omniop/api build` produces `dist/server.js`; `node apps/api/dist/server.js` + `curl -s localhost:4000/v1/health/ready` → `"status":"ready"`; `kill -TERM` exits 0.
- [x] **Step 7: Commit & push** (`feat(api): fastify shell with health, readiness and error contract`).

### Task 6: `apps/worker`, pg-boss heartbeat

**Files:**
- Create: `apps/worker/{package.json,tsconfig.json,tsup.config.ts}`, `apps/worker/src/jobs/heartbeat.ts`, `apps/worker/src/worker.ts`, `apps/worker/src/index.ts`
- Test: `apps/worker/src/jobs/heartbeat.test.ts`, `apps/worker/src/worker.integration.test.ts`

**Interfaces:**
- Consumes: `ServerEnv`, `createLogger`.
- Produces: `HEARTBEAT_QUEUE = 'system.heartbeat'`; `handleHeartbeat(deps: { now(): Date }): Promise<{ receivedAt: string }>`; `startWorker(deps: { databaseUrl: string; logger: Logger; heartbeatCron: string }): Promise<{ boss: PgBoss; stop(): Promise<void> }>`.

- [x] **Step 1: Failing tests:** unit `handleHeartbeat returns ISO time from injected clock`; integration `processes a heartbeat job` (start worker on test DB, `boss.send(HEARTBEAT_QUEUE, {})`, poll `boss.getJobById` until `state === 'completed'` within 10 s, then `stop()` resolves) and `starting twice is safe` (two `startWorker` calls; schedule exists once; both stop cleanly).
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** against pg-boss 12's API (read its type definitions: `createQueue`, `schedule`, `work` handler signature). `stop()` calls `boss.stop({ graceful: true })`.
- [x] **Step 4: `index.ts`:** env + logger + `startWorker`; `SIGTERM`/`SIGINT` → `stop()` then exit 0.
- [x] **Step 5: Verify** tests PASS; `pnpm --filter @omniop/worker build` then run `dist/index.js` for 5 s and `kill -TERM` → exit 0, logs contain `worker started`.
- [x] **Step 6: Commit & push** (`feat(worker): pg-boss worker with heartbeat job`).

### Task 7: `apps/web`, Next.js shell and end-to-end smoke test

**Files:**
- Create: `apps/web/{package.json,tsconfig.json,next.config.ts,next-env.d.ts}`, `apps/web/app/layout.tsx`, `apps/web/app/page.tsx`, `apps/web/app/globals.css`, `apps/web/lib/system-status.ts`
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`
- Test: `apps/web/lib/system-status.test.ts`

**Interfaces:**
- Consumes: `ReadinessResponse` (Task 3).
- Produces: `getSystemStatus(fetchImpl: typeof fetch, apiBaseUrl: string, timeoutMs?: number): Promise<{ api: 'ready' | 'degraded' | 'unreachable'; checks: Record<string, CheckResult> }>`.

- [x] **Step 1: Failing unit tests:** `ready on 200` → `api: 'ready'`; `degraded on 503 with checks` → `api: 'degraded'` and checks passed through; `reports unreachable when fetch rejects` → `api: 'unreachable'`, empty checks; `reports unreachable on invalid body`.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** `getSystemStatus` (validates the body with `ReadinessResponse`).
- [x] **Step 4: Pages.** `layout.tsx`: `<html lang="en">`, metadata title `Omniop AI`; `globals.css` first rule `html, body { background: #0a0a0a; color: #f2f2f2; }`. `page.tsx` (server component, `dynamic = 'force-dynamic'`): heading `Omniop AI`, line `The intelligence behind your AI stack.`, label `Foundation build: internal status`, and `API: ready|degraded|unreachable` from `getSystemStatus(fetch, process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000')`. `next.config.ts`: `poweredByHeader: false`, `transpilePackages: ['@omniop/contracts']`, rewrite `/api/:path*` → `${API_INTERNAL_URL}/:path*`.
- [x] **Step 5: E2E.** `playwright.config.ts` (chromium only; `webServer` starts the built API on 4000 and `next start` on 3000; `reuseExistingServer` locally). `smoke.spec.ts`: page shows heading `Omniop AI` and text `API: ready`; no console errors.
- [x] **Step 6: Verify:** `pnpm test` PASS; `pnpm build` PASS; `pnpm test:e2e` PASS.
- [x] **Step 7: Commit & push** (`feat(web): next.js shell with system status` + `test(e2e): smoke test`).

### Task 8: CI and documentation

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `DEPLOYMENT_GUIDE.md` (Local development section), `TEST_STATUS.md`, `PROJECT_STATE.md`, `KNOWN_ISSUES.md` (if anything new)

- [x] **Step 1: Workflow** `ci` on `push` and `pull_request`: `ubuntu-latest`; service `postgres` image `pgvector/pgvector:pg17` (user/password/db `omniop`/`omniop`/`omniop_test`, health check `pg_isready`); steps: `actions/checkout@v7`, `actions/setup-node@v7` (`node-version-file: .nvmrc`), `npm install -g pnpm@10.28.0`, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:migrate`, `pnpm test:integration`, `pnpm build`, `pnpm exec playwright install --with-deps chromium`, `pnpm test:e2e`, `pnpm audit --prod --audit-level high`; upload the Playwright report on failure (`actions/upload-artifact@v7`). `DATABASE_URL=postgres://omniop:omniop@localhost:5432/omniop_test`.
- [x] **Step 2: Docs.** Local development steps verified by actually running them; `TEST_STATUS.md` filled with real results and dates.
- [x] **Step 3: Push** and confirm the workflow run result (or record why it could not run).
- [x] **Step 4: Commit & push** (`ci: lint, typecheck, tests, build, e2e, audit` + `docs: slice 0 status`).

## Completion
Slice 0 is done when every step above is checked, `pnpm check`, `pnpm test:integration`, `pnpm build` and `pnpm test:e2e` pass locally, CI is green (or its blocker is documented), and `TEST_STATUS.md` records actual results. Then fast-forward `main` to `slice/0-foundation` and push.

---

## Execution record (2026-12-02)
All 8 tasks complete (`b861469..5ca2c85`); CI green. Decisions made during execution:

- **Biome:** Markdown excluded from formatting; deprecated `rules.recommended` replaced by `rules.preset` (verified rules still fire).
- **Logger:** redaction also covers `accessToken`, `refreshToken`, `clientSecret`, `databaseUrl`, `DATABASE_URL`; tests assert on quoted JSON values.
- **Migrations:** `runMigrations` holds a PostgreSQL advisory lock. Without it, concurrent migrators failed 3/3 (`duplicate key … pg_namespace_nspname_index`). Optional `migrationsFolder` parameter for bundled deployables; `createDatabase` always attaches a pool error listener.
- **Local DB:** `dev-db.sh` creates pgvector as superuser (the app role cannot).
- **API:** health endpoints exempt from rate limiting; 4xx messages pass through, 5xx hidden in production; plugin helpers typed with `App`.
- **Bundling:** tsup bundles only `@omniop/*`; npm packages stay external and deployables declare them (shared versions in the pnpm catalog). Bundled CommonJS `pg` had crashed the built server at startup.
- **Worker:** entry points keep a small `loadEnvOrExit` each (no side effects in `@omniop/config`); worker declares `pino`/`zod`.
- **Web:** typecheck runs `next typegen` first; `next-env.d.ts` git-ignored; Playwright pinned to 1.63.0 (container browsers).
- **CI:** dependency audit is a separate job.

Deferred minors are tracked in `KNOWN_ISSUES.md` (KI-12 to KI-15). Final review was an author self-review.
