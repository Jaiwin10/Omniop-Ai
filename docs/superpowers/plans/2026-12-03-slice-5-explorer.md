# Slice 5: Model Explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in people search, filter and compare AI model offerings over the real registry, seeing for every value its source, dates and whether it is verified, agreed, single-source, disputed, stale or missing, with no invented rankings.

**Architecture:** The registry gains capability and lifecycle fields from its existing sources. A derived table `registry_current` holds each offering's resolved value per field (rebuilt for the offerings a run or a dispute resolution touches), so the explorer can filter and sort in SQL across ~10,800 offerings. The API serves a filtered list, a model's detail with its history, and comparison; the web gets `/models`, `/models/[provider]/[...model]` and `/models/compare`.

**Tech Stack:** TypeScript · Drizzle/PostgreSQL · Fastify · Next.js 16 / React 19 · Vitest · Playwright

**Spec:** `docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md` §6.1 (facts are dated, guesses labelled; stale or disputed data flagged, never hidden), §6.2 (Model Explorer: search, filter, compare; missing and stale data visible; no invented rankings), §7.3, §9 (Slice 5: "Search/filter/compare over real registry data"). KNOWN_ISSUES KI-29.

## Global Constraints
- Only facts from registry sources, each with its source name and first-seen / last-confirmed dates. No scores, ranks, "best" labels or quality claims; sorting is by a stated fact (price, context window, release date, name) and says which.
- Status words for people: Verified (an admin checked the official page), Agreed (sources agree), One source, Sources disagree, Not listed (unknown); "Not re-confirmed for N days" when stale (7 days, as ADR-028).
- Numeric filters and sorts use the resolved value; offerings whose value for that field is disputed or unknown are left out **and counted** ("12 models hidden: price disputed or not listed").
- New fields, text values, from models.dev unless noted: `release_date` (YYYY-MM-DD), `knowledge_cutoff` (YYYY-MM or YYYY-MM-DD), `input_modalities` and `output_modalities` (sorted, comma-joined from `modalities.input/output`), `tool_call`, `reasoning`, `open_weights` (`true`/`false`); `retirement_date` from LiteLLM `deprecation_date` only. Capabilities come from one source to avoid vocabulary disputes; LiteLLM's `supports_*` flags are not mapped yet.
- Retired means models.dev status `deprecated` or a `retirement_date` in the past; retired models are hidden by default. The committed fixtures mark Gemini 2.5 models as deprecated, so tests that need them set `includeRetired`.
- Signed-in only (private beta). Money shown as USD per 1M tokens with the plain-language label "per million tokens (about 750,000 words)".
- Pages meet the existing quality bar: no serious axe violations in both themes, no sideways scroll at 390/768/1440, 44 px controls on touch; one signature motion per screen at most.

## Review Focus
1. **A model id containing slashes or dots** (`accounts/fireworks/models/llama-v3p1-8b`, `gpt-4.1`): detail and compare URLs round-trip → T4 and T6 tests.
2. **A filter that leaves nothing:** the page says so and offers to clear filters → T5 test.
3. **Disputed and unknown values under a numeric filter:** hidden and counted, never treated as zero → T3 test.
4. **Very long names and modality lists on a phone:** wrap, no sideways scroll → T5/T7 quality checks.
5. **`registry_current` drifting from observations** after an admin resolves a dispute: the resolved field is refreshed in the same transaction → T2 test.

---

### Task 1: Capability and lifecycle fields
**Files:** `packages/registry/src/fields.ts`, `sources/models-dev.ts`, `sources/litellm.ts`, `sources/sources.test.ts`, `read.ts` (`canonicalValue` accepts the new text forms), fixtures unchanged (already contain these keys).
**Produces:** `FIELDS` += `release_date`, `knowledge_cutoff`, `input_modalities`, `output_modalities`, `tool_call`, `reasoning`, `open_weights`, `retirement_date`; `TEXT_FIELDS` constant.
- [ ] Failing tests: models.dev fixture → `google/gemini-2.5-flash` has `release_date '2025-06-17'`, `knowledge_cutoff '2025-01'`, `input_modalities 'audio,image,pdf,text,video'`, `output_modalities 'text'`, `tool_call 'true'`, `reasoning 'true'`, `open_weights 'false'`; LiteLLM fixture → `retirement_date` equals its `deprecation_date` and no capability fields; a malformed date (`'June 2025'`) is ignored for that field only; an unknown modality is kept (lower-cased, sorted).
- [ ] Implement; run `pnpm registry:ingest` against `omniop_dev` once and record counts; commit `feat(registry): capability and lifecycle fields`.

### Task 2: Current values table
**Files:** `packages/db/src/schema/registry.ts` (+ migration `0005_registry_current.sql`, schema test global list), `packages/registry/src/current.ts` (+ `current.integration.test.ts`), `store.ts` (`applyRun` refreshes touched offerings), `read.ts` (`resolveDispute` refreshes its offering), CLI `pnpm registry:refresh` (rebuild all).
**Schema:** `registry_current(offering_id → offerings cascade, field, value text null, number numeric null, status text, last_confirmed_at, sources int, primary key (offering_id, field))`, indexes on `(field, number)` and `(field, value)`.
**Produces:** `refreshCurrent(db | tx, offeringIds: string[] | 'all', now): Promise<number>` — `number` = numeric value for price and token fields when status is verified/agreed/single-source, else null.
- [ ] Failing tests: after ingesting the fixtures, `gemini-2.5-flash` input price row is `agreed`, number `0.3`; `gemini-2.5-pro` input price is `disputed` with number null; resolving that dispute updates its row to `verified` 1.25 in the same transaction; a second identical run leaves the table identical; `refreshCurrent(db, 'all')` rebuilds 10k offerings in under 10 s (timed against `omniop_dev` once, recorded).
- [ ] Implement; verify; commit `feat(registry): current values for the explorer`.

### Task 3: Explorer queries and API
**Files:** `packages/registry/src/explore.ts` (+ integration test), `packages/contracts/src/explorer.ts`, `apps/api/src/modules/explorer/routes.ts` (+ integration test), `apps/api/src/app.ts`.
**Interfaces:**
```ts
ExploreQuery = { q?: string; provider?: string; maxInputPrice?: number; maxOutputPrice?: number; minContext?: number;
  inputModality?: string; toolCall?: boolean; reasoning?: boolean; openWeights?: boolean; includeRetired?: boolean;
  sort: 'name' | 'input_price' | 'output_price' | 'context_window' | 'release_date'; dir: 'asc' | 'desc'; limit: 1..100 (25); offset: 0.. }
exploreModels(db, query, now): Promise<{ models: ModelSummary[]; total: number; hidden: { field: string; count: number }[] }>
ModelSummary = { providerId; providerName; modelKey; displayName; fields: Record<Field, ResolvedField> }   // only list fields
modelDetail(db, provider, model, now): Promise<{ model: ModelSummary & { fields: all }; history: { field; sourceId; sourceName; value; firstSeenAt; lastConfirmedAt }[]; openDisputes: string[] } | null>
```
Routes (signed in): `GET /v1/models` (query as above), `GET /v1/models/:provider/*` (model key may contain `/`), `GET /v1/models/compare?m=provider/model&m=…` (2–4).
- [ ] Failing tests: `maxInputPrice=0.5` returns agreed cheap models and reports `gemini-2.5-pro` among hidden (`input_price` disputed); `sort=input_price` orders by the resolved number with nulls never first; retired (status `deprecated` or a past `retirement_date`) excluded unless `includeRetired`; `q` matches name and key case-insensitively; a model key with slashes resolves in detail; compare with 1 or 5 models → 400; signed out → 401.
- [ ] Implement; verify; commit `feat(api): model explorer`.

### Task 4: Shared value display
**Files:** `apps/web/components/models/{value-cell,status-chip,format}.tsx|ts` (+ tests), `apps/web/lib/i18n/en.ts` (`models`).
**Produces:** `formatField(field, value): string` (prices `USD 0.30`, tokens `1,048,576` → "1M tokens" short form with exact value in the details, booleans Yes/No, modalities in words, dates `17 Jun 2025`); `<ValueCell field resolved />` (value, chip, and a disclosure with each source's value and dates); `modelHref(provider, modelKey)` and `parseModelPath(segments)` (round-trip keys with `/`).
- [ ] Failing tests: each status renders its plain word and stale adds "Not re-confirmed for 9 days"; unknown renders "Not listed", never `0`; the disclosure lists both sources of a disputed price with their values and dates; `parseModelPath(['fireworks-ai','accounts','fireworks','models','x'])` round-trips `modelHref`.
- [ ] Implement; commit `feat(web): honest value display for registry facts`.

### Task 5: Explorer page
**Files:** `apps/web/app/models/page.tsx`, `apps/web/components/models/{explorer,filters,results}.tsx` (+ tests); account menu link "Models"; welcome page link "Explore models" for signed-in people; `tests/e2e/models.spec.ts`; `quality.spec.ts` += `/models`.
**Behaviour:** filters in the URL (shareable, back button works); results as a table on ≥ 768 px and cards below; sort control names the fact; "Compare" checkboxes (max 4) with a sticky compare bar; hidden counts shown above results; empty result offers "Clear filters"; source line "Data: models.dev and LiteLLM (MIT), updated daily".
- [ ] Failing tests: changing a filter updates the URL and the results; the hidden count message appears for a price filter; selecting a fifth model is refused with a message; e2e (fixtures seeded): search `gemini`, filter max input price 0.5, open a model, see both sources and dates; select two and compare.
- [ ] Implement; verify (axe, overflow, screenshots at 390/768/1440 reviewed by eye); commit `feat(web): model explorer`.

### Task 6: Model detail and compare pages
**Files:** `apps/web/app/models/[provider]/[...model]/page.tsx`, `apps/web/app/models/compare/page.tsx`, `apps/web/components/models/{detail,history,compare}.tsx` (+ tests); `quality.spec.ts` += a detail and a compare page.
**Behaviour:** detail groups fields (Prices · Limits · Capabilities · Lifecycle), each with `ValueCell`; "What changed" lists observation history newest first per field; open disputes are named. Compare shows the chosen models as columns, rows by field, differences highlighted by a subtle marker (not colour alone); no "winner".
- [ ] Failing tests: history lists a price change with both dates; compare highlights a differing row and leaves an equal row plain; a missing value shows "Not listed"; e2e covers detail and compare URLs with a slash-containing key.
- [ ] Implement; verify; commit `feat(web): model detail and comparison`.

### Task 7: Quality, documents, merge
- [ ] Full quality pass; ADR (current-values table; capability fields from one source); KNOWN_ISSUES (KI-29 partly resolved; LiteLLM capability flags unmapped; gateways listed as providers); DEPLOYMENT_GUIDE (`registry:refresh`); PROJECT_STATE; TEST_STATUS; CI green (verify pushes with `git ls-remote`); self-review; merge.

---

## Execution record (2026-12-03)
All seven tasks done inline (executing-plans), test-first, on `slice/5-explorer`. Rulings:
- **T1:** `canonicalValue` validates the new text fields' stored forms.
- **T2:** `registry_current` stores the newest confirmation and computes staleness at read time.
- **T3:** field resolution extracted from `searchOfferings` into a shared `resolvedFields()`.
- **T5:** one responsive results structure; filters in the URL through the History API; e2e raises the API's per-address limit with KI-39 recorded.
- **T6:** detail and compare e2e use fixture models (slash keys pinned by unit and API tests); disputed sources shown open.
Mid-slice, the founder's product-evolution directive (ADR-034) re-cut the roadmap; Slice 5 was kept because Blueprint reuses its tables and pages.
Results: see `TEST_STATUS.md` (Slice 5).

