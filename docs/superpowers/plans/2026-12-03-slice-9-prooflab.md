# Slice 9: ProofLab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A person adds their own provider key and a small set of their own examples with expected answers, then runs the project's candidate models on them under identical conditions. Omniop measures each model's pass rate, latency, tokens, retries, failures and **cost per successful result**, with caps on cases, calls, spend and time, cancellation, and confirmation before large runs. Measured, estimated and catalog (third-party) figures are labelled as such.

**Architecture:**
- `apps/api/src/modules/vault` envelope-encrypts keys (AES-256-GCM data key per secret, wrapped by `KEY_ENCRYPTION_KEY`); keys are never returned, logged or exported.
- `packages/providers` gains Anthropic and OpenAI adapters on their official SDKs and `providerFor(id, key)`.
- A pure package `@omniop/prooflab` holds evaluators (exact, contains, JSON with required fields), run planning with worst-case cost and limits, and the result summary.
- Runs execute inside the API process (bounded: ≤ 80 calls, ≤ 10 minutes), one at a time per workspace, with state in PostgreSQL; on start-up, runs left `running` are marked `interrupted`. Run records snapshot cases, models, prices and limits so they are reproducible.
- BYOK spend is the person's money and is not counted against Omniop's USD 10 cap; it is bounded by the run's own spend limit.

**Spec:** spec §12 (ProofLab), ADR-034; CLAUDE.md (never log secrets, untrusted content is data, live tests opt-in).

## Global Constraints
- **Keys:** stored only encrypted; the API answers with provider, label and dates; never in logs, errors, exports or the web app after submission. Deleting a key or the account removes it. Without `KEY_ENCRYPTION_KEY`, adding keys is refused with a plain message.
- **Limits per run:** ≤ 20 cases, ≤ 4 models, ≤ 80 calls (one retry each on rate-limit, unavailable or timeout), ≤ 10 minutes, a spend limit the person sets (USD 0.01–20, default USD 1) checked against the worst case before starting and against measured cost while running. Confirmation is required when the worst case exceeds USD 0.50 or the run makes more than 20 calls.
- **Evaluators:** deterministic first (exact match after trimming, contains-all and contains-none, valid JSON with required fields). A person's review overrides the automatic verdict. LLM judging is not built in this slice (KI).
- **Untrusted content:** case inputs and model outputs are data; outputs are never executed or rendered as HTML.
- **Measured vs estimated vs catalog:** run figures say "measured in this run"; blueprint and economics figures stay "estimate"; prices say "catalog price".
- Tests use the fake provider; live provider tests are opt-in (`LIVE_PROVIDER_TESTS=1`) and use economical models.

## Review Focus
1. A key never appears in any response, log line or export → T4 tests.
2. Worst case over the limit → refused before any call; measured cost reaching the limit stops the run → T3/T5 tests.
3. Cancellation stops between calls; already-spent cost stays recorded → T5 test.
4. A model with zero passes has no cost per successful result ("none passed"), not infinity or zero → T3 test.
5. A provider failure (auth, rate limit) is recorded per call, retried once where sensible, and never leaks the key → T2/T5 tests.

---

### Task 1: Key vault
**Files:** `packages/config` (`KEY_ENCRYPTION_KEY`, base64 32 bytes, optional), `apps/api/src/modules/vault/{vault.ts,vault.test.ts}`.
- [ ] Failing tests: round trip; each secret gets a fresh data key and IV; tampered ciphertext or wrong master key fails; config refuses a malformed master key.
- [ ] Implement with `node:crypto`; commit `feat(api): envelope-encrypted key vault`.

### Task 2: Anthropic and OpenAI adapters
**Files:** `packages/providers/src/{anthropic,openai,registry}.ts` + tests (injected client stand-ins).
- [ ] Failing tests per adapter: text deltas; usage including cached input; stop reasons (length, refusal); HTTP status → error kind; abort; no temperature sent to Anthropic; `providerFor` maps registry ids `google`, `anthropic`, `openai` and refuses others.
- [ ] Implement; commit `feat(providers): Anthropic and OpenAI adapters`.

### Task 3: ProofLab engine (pure)
**Files:** `packages/prooflab/src/{evaluate,plan,summary}.ts` + tests; contracts `packages/contracts/src/prooflab.ts`.
- [ ] Failing tests: each evaluator; plan limits (cases, models, calls); worst-case cost exact; confirmation threshold; summary per model (pass rate, median latency, tokens, retries, failures, measured cost, cost per successful result or none) with human verdicts overriding.
- [ ] Implement; commit `feat(prooflab): evaluators, run planning and results`.

### Task 4: Storage, keys and task sets API
**Files:** schema `prooflab.ts` (`provider_keys`, `proof_sets`, `proof_runs`, `proof_results`), migration, schema test, export/deletion; `apps/api/src/modules/prooflab/{keys,sets}.ts` + integration tests.
- [ ] Failing tests: add, list (no secret), replace and delete a key; a key never appears in responses, logs or the export; task set saved and validated; another workspace 404.
- [ ] Implement; commit `feat(api): provider keys and task sets`.

### Task 5: Runs
**Files:** `apps/api/src/modules/prooflab/{runner,runs}.ts` + integration tests.
**Routes:** `POST /v1/projects/:id/prooflab/runs` (plan → 409 `confirmation_required` with the estimate unless confirmed; 422 over limits), `GET …/runs`, `GET …/runs/:runId`, `POST …/runs/:runId/cancel`, `PATCH …/runs/:runId/results/:resultId` (review).
- [ ] Failing tests (fake provider): a run measures and summarises; retries once on rate limit; auth failure recorded without the key; spend limit stops it; cancellation; interrupted on restart; one active run per workspace; other workspace 404.
- [ ] Implement; commit `feat(api): ProofLab runs`.

### Task 6: Web
**Files:** `apps/web/components/prooflab/*` + tests; project page section; e2e.
**Behaviour:** "Test on your own examples": keys (add, replace, remove; shows only label and date), cases editor (input, expected kind and value), model choice from the options (only providers with a key), spend limit, estimate and confirmation, progress, results with cost per successful result and review buttons; labels for measured vs estimate vs catalog.
- [ ] Failing tests and e2e (fake provider); axe; 390 px.
- [ ] Implement; commit `feat(web): ProofLab`.

### Task 7: Documents, merge
- [ ] ADR (BYOK envelope encryption; in-process bounded runner; BYOK outside the Omniop cap; deterministic evaluators first); THREAT_MODEL; KNOWN_ISSUES (LLM judging, providers without adapters, single API instance runner, key rotation of the master key); PROJECT_STATE; TEST_STATUS; CI; merge.
