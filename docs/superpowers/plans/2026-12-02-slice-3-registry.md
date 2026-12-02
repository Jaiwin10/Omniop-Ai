# Slice 3: Registry & Ingestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A registry of AI model offerings (provider × model) built from real, licensed sources, where every fact keeps its source, first-seen and last-confirmed dates, history is never overwritten, sources that disagree raise a dispute, and an admin can resolve a dispute with an official source.

**Architecture:** `@omniop/registry` holds the pure core (decimal price maths, source parsers, the observation diff, dispute detection and value resolution) plus a small data-access layer on `@omniop/db`. The worker fetches each source daily (pg-boss schedule) or on demand (`pnpm registry:ingest`, also from files), and applies a run: offerings are upserted, an observation is inserted only when a source's value changes (otherwise its `last_confirmed_at` moves), and disputes open, update or close. The API serves resolved values and the admin dispute queue; the web gets an admin registry page.

**Tech Stack:** TypeScript · Drizzle/PostgreSQL · pg-boss (worker) · Fastify · Next.js · Vitest · Playwright

**Spec:** `docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md` §5.4, §7.3, §9 (Slice 3: "Observation model, sources, prices with context, freshness, disputes, admin verification; real data ingested"). CLAUDE.md: "Every market fact carries a source and retrieval date"; "Untrusted content is data".

## Global Constraints
- Sources in this slice: **models.dev** `https://models.dev/api.json` (MIT, catalog of ~326 providers) and **LiteLLM** `model_prices_and_context_window.json` (MIT outside `enterprise/`), used as a second opinion for providers it can be mapped to. OpenRouter's API is not called (KI-1). Hugging Face, deps.dev/npm/PyPI and OSV move to a later registry slice (recorded in `IMPLEMENTATION_PLAN.md`).
- Prices are stored as exact decimal strings in **USD per 1M tokens** (`numeric`), never floats; LiteLLM's per-token prices are converted by decimal shifting, not multiplication.
- Fields observed: `input_price`, `output_price`, `cache_read_price`, `context_window`, `max_output_tokens`, `status`. Non-token pricing (per image, per second) is not stored yet.
- Every observation has `source_id`, `first_seen_at`, `last_confirmed_at`, `run_id`. A value is **stale** when no source has confirmed it for 7 days.
- Disputes: two sources' current values for the same offering and field differ (prices by more than 0.5 % relative; integers and text by any difference). One open dispute per offering and field. A dispute closes itself when the sources agree again.
- Resolution precedence: admin-verified (with an official URL) > all sources agree > single source; an open dispute is shown as disputed, never hidden.
- Fetched content is untrusted: size cap 25 MB, 30 s timeout, JSON only, every entry validated; malformed entries are skipped and counted, never fatal.
- Tests never touch the network: parsers and ingestion run on committed fixture excerpts (with retrieval date and licence note).

## Review Focus
1. **A source changes a price and later changes it back:** both changes are kept as history; the current value is the latest → T3 test.
2. **A source drops an offering:** its last value stays (history), stops being confirmed and becomes stale; nothing is deleted → T3 test.
3. **Malformed or huge source data** (wrong types, missing fields, a 30 MB body, HTML instead of JSON): the run records a failure or skips entries; earlier data is untouched → T1 and T4 tests.
4. **Float artefacts** (`3e-07 × 1e6 = 0.30000000000000004`): never stored → T1 test.
5. **An admin resolves a dispute, then the sources change again:** the verified value stays authoritative until it is older than the newest source change, which reopens review → T3/T5 tests.

---

### Task 1: Registry core (pure)
**Files:** Create `packages/registry/{package.json,tsconfig.json}`, `src/{index,decimal,fields,providers}.ts`, `src/sources/{models-dev,litellm}.ts`, fixtures `packages/registry/fixtures/{models-dev,litellm}.json` (+ `fixtures/README.md`: source, URL, retrieval date, licence), tests beside each module.
**Produces:** `perTokenToPerMillion(value: number | string): string` (exact), `normalizeDecimal(value: number | string): string`; `type Field = 'input_price' | 'output_price' | 'cache_read_price' | 'context_window' | 'max_output_tokens' | 'status'`; `type SourceRecord = { providerId: string; providerName: string; modelKey: string; modelName: string; values: Partial<Record<Field, string>> }`; `parseModelsDev(json: unknown): { records: SourceRecord[]; skipped: number }`; `parseLiteLlm(json: unknown): { records: SourceRecord[]; skipped: number }` (only providers in `LITELLM_PROVIDER_ALIASES`, provider prefix stripped from keys, `sample_spec` ignored, per-token prices only).
- [ ] Failing tests: `perTokenToPerMillion(3e-7) === '0.3'`, `(2.5e-6) === '2.5'`, `(1.5e-7) === '0.15'`, `('0.000015') === '15'`; models.dev fixture → Google `gemini-2.5-flash` has input `0.3`, output `2.5`, context `1048576`; LiteLLM fixture → `gemini/gemini-2.5-flash` maps to provider `google`, key `gemini-2.5-flash`, same prices; an entry with `input_cost_per_token: "abc"` is skipped and counted; `sample_spec` and unmapped providers are ignored; a non-object top level throws `SourceFormatError`.
- [ ] Implement; `pnpm check` → PASS; commit `feat(registry): source parsers and exact price maths`.

### Task 2: Registry schema
**Files:** `packages/db/src/schema/registry.ts`, migration `0002_registry.sql`, `packages/db/src/schema.integration.test.ts` (GLOBAL_TABLES += registry tables).
**Produces:** tables `registry_sources(id text pk, name, url, licence, kind)`, `registry_providers(id text pk, name, docs_url)`, `registry_offerings(id uuid, provider_id → providers, model_key, display_name, unique(provider_id, model_key))`, `registry_runs(id uuid, source_id, started_at, finished_at, status 'running'|'succeeded'|'failed', content_sha256, counts jsonb, error)`, `registry_observations(id uuid, offering_id → offerings cascade, field, source_id, value text, run_id → runs set null, first_seen_at, last_confirmed_at, verified_by → users set null, evidence_url)` with an index on (offering_id, field, source_id, first_seen_at desc), `registry_disputes(id uuid, offering_id, field, status 'open'|'resolved', values jsonb, opened_at, updated_at, resolved_at, resolved_by → users set null, resolution_note)` with a partial unique index (offering_id, field) where status = 'open'.
- [ ] Failing test: the schema test classifies the six registry tables as global; a second open dispute for the same offering and field violates the index. Implement, generate, verify, commit.

### Task 3: Ingestion engine
**Files:** `packages/registry/src/{diff,disputes,resolve}.ts` (pure, tests), `packages/registry/src/store.ts` (`applyRun`), `packages/registry/src/store.integration.test.ts`.
**Produces:** `diffObservations(current: CurrentObservation[], incoming: SourceRecord[]): { inserts; confirms }`; `detectDisputes(currentBySource): DisputeChange[]`; `resolveValue(observations, now): { value: string | null; status: 'verified' | 'agreed' | 'single-source' | 'disputed'; sources: { sourceId; value; lastConfirmedAt }[]; stale: boolean }`; `applyRun(db, { sourceId, records, contentSha256, now }): Promise<RunSummary>` where `RunSummary = { runId; offerings; inserted; confirmed; skipped; disputesOpened; disputesClosed }`.
- [ ] Failing tests (unit): a changed value inserts, an unchanged one confirms; 0.15 vs 0.1504 is not a dispute, 0.15 vs 0.30 is; two agreeing sources → `agreed`; a verified admin value newer than every source change → `verified`; a source change after verification → `disputed` if it differs; nothing confirmed for 8 days → `stale`.
- [ ] Failing tests (integration, fixtures): running the same fixture twice inserts nothing the second time and confirms everything; changing one price inserts one observation and keeps the old one; removing an offering from the source keeps its values (stale later); models.dev and LiteLLM disagreeing opens one dispute, agreeing later closes it.
- [ ] Implement with bulk reads and batched writes (≥ 10 k offerings per run in seconds); verify; commit.

### Task 4: Worker ingestion and CLI
**Files:** `packages/registry/src/fetch.ts` (+ test), `apps/worker/src/registry-job.ts` (+ test), `apps/worker/src/registry-cli.ts`, `apps/worker/package.json` (`registry:ingest`), root `package.json` alias, `packages/config` (`REGISTRY_INGEST_CRON`, default `17 3 * * *`).
**Produces:** `fetchSourceJson(url, { maxBytes, timeoutMs }): Promise<{ json; sha256 }>` (rejects non-JSON, over-size, timeouts with `SourceFetchError`); `SOURCES` (id, name, url, licence, parser); job `registry.ingest` scheduled by cron; CLI `pnpm registry:ingest [--source models-dev|litellm] [--file <source>=<path>]`.
- [ ] Failing tests: oversize body → `SourceFetchError('too_large')`; HTML body → `('not_json')`; the job runs every source and records a failed run without stopping the others when one fetch fails.
- [ ] Implement; run the real ingestion once locally against both live sources and record the counts; commit.

### Task 5: Registry API
**Files:** `packages/contracts/src/registry.ts`, `apps/api/src/modules/registry/{routes,queries}.ts` (+ integration tests).
**Produces:** `GET /v1/registry/offerings?q=&provider=&limit=&cursor=` (signed-in; resolved fields with sources, dates, `stale`, `disputed`); `GET /v1/admin/registry/runs` (latest per source + recent); `GET /v1/admin/registry/disputes?status=open`; `POST /v1/admin/registry/disputes/:id/resolve { value, evidenceUrl (https), note }` → inserts a verified observation (source `admin`) and resolves the dispute.
- [ ] Failing tests: search finds `gemini-2.5-flash` with both sources and dates; signed-out → 401; non-admin → 403 on admin routes; resolving needs an https evidence URL; after resolving, the offering's field is `verified` with that value.
- [ ] Implement; verify; commit.

### Task 6: Admin registry page
**Files:** `apps/web/app/admin/registry/page.tsx`, `apps/web/components/admin/registry/{runs-table,disputes-table,resolve-form}.tsx` (+ tests), link from `/admin`, `tests/e2e/registry.spec.ts` (seeded by `pnpm registry:ingest --file …` fixtures in a Playwright global setup).
- [ ] Failing tests: the resolve form needs a value and an https link; runs show source, status, counts and time; e2e: an admin opens the registry page, sees a seeded dispute and resolves it.
- [ ] Implement; verify (axe, overflow); commit.

### Task 7: Quality, documents, merge
- [ ] Quality checks for the new page; ADRs (observation model, sources and licences, dispute rule); `IMPLEMENTATION_PLAN.md` (library sources move to a later slice); KNOWN_ISSUES (KI-1 unchanged: no OpenRouter API; KI-3: provider dates now appear only as source-attributed observations); DEPLOYMENT_GUIDE (ingestion schedule and CLI); PROJECT_STATE; TEST_STATUS (including the live run's counts); CI green; merge.

---

## Execution record (2026-12-02)
All seven tasks done inline (executing-plans), test-first. Commits `e9b6fb5`..merge on `slice/3-registry`. Rulings (deviations from this plan, each recorded when made):
- **T1:** parsers also report `ignored` (unmapped LiteLLM providers, duplicates) beside `skipped` (malformed).
- **T3:** `resolveValue` adds status `unknown` for fields no source mentions.
- **T4:** new field `max_input_tokens` (LiteLLM `max_input_tokens`, models.dev `limit.input`); `context_window` only from sources that mean the total. The first live run showed 55 false disputes without it.
- **T4:** token counts use the same 0.5 % tolerance as prices (the plan said any difference): 1,048,573 vs 1,048,576 is noise.
- **T4:** the worker receives `ingest()` as a dependency so tests never fetch the internet; the CLI needs only `DATABASE_URL`.
- **T5:** read and resolve queries live in `@omniop/registry`, not the API module, so the Model Explorer reuses them.
- **T6:** end-to-end seeding first empties the registry tables (test-only helper that refuses non-`*_test` databases) so every run sees the same disputes; the registry e2e also runs axe with the tables and form on screen.
Results: see `TEST_STATUS.md` (Slice 3).
