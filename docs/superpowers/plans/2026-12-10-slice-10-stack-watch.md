# Slice 10: Stack Watch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A person saves ("watches") one architecture option. Whenever the registry changes, Omniop re-checks only the models that option uses and raises a plain-language alert for each change that touches it: a price went up or down, a price can no longer be confirmed, the model is retiring or retired, or it left the catalog. Each alert shows what still works, the monthly cost before and after, and what the option rules would pick today; the person can keep the new prices, design options again, test the alternative in ProofLab, or stop watching. Changes to models the option does not use produce no alert.

**Architecture:**
- `@omniop/watch` (pure): `detectChanges(baseline, current, now)` and `costImpact(choices, prices)` with exact money maths; plus `checkWatches(db, now)` that reads current facts only for watched offerings (`factsFor` in `@omniop/registry`), records alerts once per change (dedupe key) and marks resolved ones.
- Tables `watches` (one per project: watched architecture, baseline snapshot of each model's facts and monthly cost) and `watch_alerts`, workspace-scoped.
- The worker runs `checkWatches` after every registry ingest; the API offers "Check now".
- The API computes impact and today's re-evaluated choice at read time from the stored brief and current candidates (no model call).

**Spec:** spec §12 (Stack Watch), ADR-034, ADR-038; CLAUDE.md (facts with source and date; no invented figures).

## Global Constraints
- **Only what touches the saved option:** facts are read for watched offerings only; an alert names the component(s) affected through the option's graph.
- **Kinds:** `price_up`, `price_down` (input or output price, exact comparison), `price_unconfirmed` (no usable price now: disputed or missing), `retiring` (retirement date within 90 days), `retired` (retirement date passed or status deprecated), `removed` (offering no longer in the catalog).
- **Impact:** monthly cost before and after from the option's own calls and tokens per call; unknown after-cost is "cannot be estimated", never guessed.
- **Re-evaluation:** what the same option rule picks today for the affected component, with its catalog price, or "no priced model meets this need".
- **Keep:** accepting new facts makes them the new baseline and resolves the alerts; alerts are kept as history.
- **Idempotent checks:** the same change never raises two alerts; a change that reverts resolves its alert.

## Review Focus
1. An unwatched model's price change raises nothing → T2 test.
2. A price change on a watched model raises one alert, once, with exact before/after cost → T1/T2 tests.
3. Disputed price → "cannot be confirmed", cost after unknown → T1 test.
4. Retired model → still-works "no", replacement from today's rule → T3 test.
5. Other workspaces see nothing → T3 test.

---

### Task 1: Contracts and detector (pure)
**Files:** `packages/contracts/src/watch.ts`; `packages/watch/src/{detect,impact,index}.ts` + tests.
- [ ] Failing golden tests for each change kind, exact cost before/after, unknown after-cost, no change → no alerts.
- [ ] Implement; commit `feat(watch): change detection and cost impact`.

### Task 2: Storage and checker
**Files:** `packages/registry/src/facts.ts`; schema `watches.ts`, migration, schema test; `packages/watch/src/check.ts` + integration test; export/deletion.
- [ ] Failing tests: registry run changing a watched model's price → one alert; changing an unwatched model → none; running the check twice → still one; reverting → resolved; export includes watches and alerts.
- [ ] Implement; commit `feat(watch): watched options and alerts`.

### Task 3: Worker and API
**Files:** `apps/worker/src/jobs/registry.ts` (check after ingest); `apps/api/src/modules/watch/routes.ts` + integration test.
**Routes:** `PUT /v1/projects/:id/watch` (`{ architectureId }`), `GET /v1/projects/:id/watch` (status, alerts with impact and today's pick), `POST …/watch/check`, `POST …/watch/keep`, `DELETE …/watch`.
- [ ] Failing tests: watch, change, alert with impact and re-evaluation; keep re-baselines; other workspace 404; worker runs the check after ingest.
- [ ] Implement; commit `feat(api): Stack Watch`.

### Task 4: Web
**Files:** `apps/web/components/watch/*` + tests; "Watch this option" on options; Stack Watch section; e2e.
- [ ] Failing tests and e2e; axe; 390 px.
- [ ] Implement; commit `feat(web): Stack Watch`.

### Task 5: Documents, merge
- [ ] ADR; KNOWN_ISSUES; PROJECT_STATE; TEST_STATUS; CI; merge.
