# Slice 8: Unit Economics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** For each architecture option, show what running it costs per month and per person at 100, 1,000, 10,000 and 100,000 people, what the person earns at their price, where they break even, and how that moves under scenarios (twice the usage, AI prices change, cache reuse), with every number computed exactly and every assumption visible.

**Architecture:** A pure package `@omniop/economics` (exact BigInt money maths from `@omniop/spend/money`) shared by the API and the web app, so the simulator recalculates instantly in the browser and the server can compute the same results later (Build Handoff). The person's own business figures (price, paying share, payment fees, hosting, other services) are stored per project in `project_economics` (workspace-scoped). AI cost comes from the saved blueprint's choices (tokens per call, registry prices); nothing is computed by a model.

**Spec:** spec §12 (Unit Economics), ADR-038; CLAUDE.md (no arbitrary cost figures, assumptions visible).

## Global Constraints
- **No invented business figures.** Omniop has no sourced prices for hosting, databases or payment providers; those are entered by the person and default to zero with the plain notice "not included until you enter it". Never a guessed Stripe fee or server price.
- **AI cost scales with people:** calls = people × uses per person (from the brief, else the blueprint's assumption) × usage multiplier; tokens per call from the blueprint choice; registry prices; AI price change applies to every model price; cache reuse charges that share of input tokens at the cached price when the registry lists one, otherwise no saving and a note says so.
- **Exact maths:** nano-dollar BigInt, rounding up costs; margins may be negative and are signed; break-even is the smallest number of people with margin ≥ 0 (search over the exact function), or "not at this price" when each extra person loses money.
- **Gaps stay gaps:** components without a priced choice are excluded from totals and counted in a visible note.
- Deferred and recorded as known issues: development AI spend range, calibration against actual bills, embeddings/OCR/search pricing (KI-48).

## Review Focus
1. Zero people paying, zero price, or a free product → margin is the negative cost; break-even says "not at this price" → T2 test.
2. Cache reuse on a model without a cached price → no saving, note shown → T2 test.
3. Old saved blueprints without a cached price field still load → T1 contract test.
4. Payment fee per payment applies per paying customer, percentage on revenue → golden test.
5. Another workspace cannot read or write a project's figures → T3 test.

---

### Task 1: Contracts and cached price on choices
**Files:** `packages/spend/package.json` (`./money` export), `packages/contracts/src/economics.ts`, `packages/contracts/src/blueprint.ts` (`ChosenModel.cachedInputPerM?`), `packages/blueprint/src/engine.ts`.
- [ ] Failing tests: a blueprint choice carries the candidate's cached input price when listed; `EconomicsInputs` rejects negative amounts and percentages above 100.
- [ ] Implement; commit `feat(contracts): economics inputs and cached prices on choices`.

### Task 2: Economics engine (pure, golden-tested)
**Files:** `packages/economics/{package.json,tsconfig.json,src/index.ts,src/engine.ts,src/engine.test.ts}`.
**Produces:** `SCALES = [100, 1000, 10000, 100000]`; `economicsFor(option, inputs, scenario, usesPerPerson) → { rows: Row[]; breakEven: number | null; notes: string[] }` with `Row = { people, aiUsd, otherUsd, feesUsd, totalUsd, perPersonUsd, revenueUsd, marginUsd }` (margin signed).
- [ ] Failing golden tests with hand-computed values: AI cost at each scale; usage ×2 doubles AI cost exactly; AI price +30 %; 50 % cache reuse with and without a cached price; payment fees (percentage plus fixed per paying customer); fixed costs counted once; break-even exact; free product → no break-even; gaps excluded and noted.
- [ ] Implement; commit `feat(economics): exact running costs, margins and break-even`.

### Task 3: Storage and API
**Files:** `packages/db/src/schema/economics.ts`, migration, schema test; `apps/api/src/modules/economics/{store,routes}.ts` + integration test; export.
**Routes:** `GET /v1/projects/:id/economics` → `{ inputs, usesPerPerson }` (defaults when none saved); `PUT` same path validates and saves.
- [ ] Failing tests: defaults before saving; saved figures read back; invalid figures 400; other workspace 404; export includes them; deletion removes them.
- [ ] Implement; commit `feat(api): project economics figures`.

### Task 4: Web simulator
**Files:** `apps/web/components/economics/{simulator,table}.tsx` + tests; project page section; e2e in `projects.spec.ts`.
**Behaviour:** "Running costs and margins" under the options: option picker, figures form, scenario controls, a table per scale (AI, other costs, payment fees, total, per person, revenue, margin), break-even sentence, notes; recalculates as you type; "Save figures".
- [ ] Failing tests: table shows the four scales and labels estimates; changing the price changes the margin without a request; saving sends the figures; e2e: enter a price, see break-even, reload keeps it; axe and no sideways scroll at 390 px.
- [ ] Implement; commit `feat(web): unit economics simulator`.

### Task 5: Documents, merge
- [ ] ADR (person-entered business figures, shared pure engine, scenarios); KNOWN_ISSUES (development spend range and calibration deferred; currency USD only); PROJECT_STATE; TEST_STATUS; CI; merge.
