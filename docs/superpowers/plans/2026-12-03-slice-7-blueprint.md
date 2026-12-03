# Slice 7: Architecture Blueprint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** From a confirmed project brief, Omniop builds 2–4 materially different architecture options as a versioned graph (components, models, services and how they connect), each choice linked to registry evidence with a monthly cost estimate from stated assumptions, plus a diagram, a decision table and dependency questions ("what depends on X", "what costs most").

**Architecture:** A pure package `@omniop/blueprint` (requirements per component, option profiles, cost estimate with `@omniop/spend` money maths, graph building, evidence check). Candidates come from `registry_current` through a new `candidateModels()` query in `@omniop/registry`. No model call: every choice is a rule over registry facts. Graphs are stored in PostgreSQL tables (`architectures`, `architecture_nodes`, `architecture_edges`), workspace-scoped, one row per option, grouped by generation. The project page gains an "Architecture options" section with an SVG diagram drawn in code.

**Spec:** spec §12 (Blueprint A4–A6, evidence and trust), ADR-034/035/036; CLAUDE.md (no fabricated data; facts carry source and date).

## Global Constraints
- **No quality claims.** The registry has no benchmarks; options differ by explicit, displayed criteria only:
  - `cheapest`: lowest estimated monthly cost among models meeting every hard requirement.
  - `balanced`: cheapest model that also has a reasoning mode, a context window ≥ 128,000 and a release date in the last 18 months.
  - `capable`: among models meeting the requirements, the largest context window, then reasoning mode, then most recent release; price only breaks ties.
  - `private` (only when the brief has `sensitiveData` true or a `dataResidency`): cheapest model with open weights, labelled "can be self-hosted; hosting cost not included".
  Two profiles that pick identical models for every component are merged and the shared label says so; at least one option always exists (or an explicit "no priced model meets this need" per component).
- **Hard requirements per AI component:** text in/out for language components; image input for `image_understanding`, `ocr`; audio input for `speech_to_text`; image output for `image_generation`; audio output for `text_to_speech`; tool calling for `chat_assistant` when integrations exist; not retired; input and output price usable (verified, agreed or single-source).
- **Direct providers only** for model choices: `openai, anthropic, google, mistral, deepseek, xai, cohere, amazon-bedrock, azure, groq, togetherai, fireworks-ai` (a documented filter, ADR; resellers stay visible in the explorer, KI-41).
- **One model is valid:** if one model satisfies every language component it is used for all of them in `cheapest` and `balanced` (simpler architecture); never force several providers.
- **Costs are estimates from assumptions:** monthly users (brief, else 1,000 assumed), uses per person per month (brief, else 20 assumed), tokens per call per capability from a documented table (e.g. summarization 2,000 in / 300 out); every assumption is listed with its origin; prices are the registry's current values with sources and dates; money is exact (`costNano`), shown as a range ×0.5–×2 labelled "estimate".
- **Evidence check:** every number or price in an option's text must equal a value in its evidence records (`checkGrounding(text, evidence)`); options failing it are not saved.
- Conventional (`no_ai`) components appear in the graph with their non-AI option and no model.

## Review Focus
1. **No candidate meets a need** (e.g. no priced text-to-speech model): the component says so plainly; no invented choice → T2 test.
2. **Disputed or stale prices:** disputed prices are excluded from estimates (not guessed); stale ones are used but flagged → T1/T2 tests.
3. **Brief changed after a blueprint:** generating again creates a new generation; old ones stay readable → T3/T4 tests.
4. **A project with only conventional components:** one option, no models, cost "no AI spend" → T2 test.
5. **Graph integrity:** every edge references nodes of the same architecture → T3 test (foreign keys).

---

### Task 1: Candidate models from the registry
**Files:** `packages/registry/src/candidates.ts` (+ integration test), export.
**Produces:** `candidateModels(db, needs: { inputModalities?: string[]; outputModalities?: string[]; toolCall?: boolean; openWeights?: boolean }, now): Promise<Candidate[]>` with `Candidate = { providerId; modelKey; displayName; inputPerM; outputPerM; cachedInputPerM?; contextWindow?: number; reasoning: boolean; openWeights: boolean; releaseDate?: string; stale: boolean; evidence: { field; value; status; sources: { sourceId; value; lastConfirmedAt }[] }[] }`; `DIRECT_PROVIDERS` constant.
- [ ] Failing tests (fixtures + synthetic records): only direct providers; retired excluded; disputed price excluded; modality needs respected; evidence lists each used field with sources and dates; stale flagged.
- [ ] Implement over `registry_current`; commit `feat(registry): candidate models for blueprints`.

### Task 2: Blueprint engine (pure)
**Files:** `packages/blueprint/{package.json,tsconfig.json}`, `src/{index,requirements,profiles,costs,graph,grounding}.ts` + tests; contracts `packages/contracts/src/blueprint.ts` (`BlueprintOption`, `GraphNode`, `GraphEdge`, `Assumption`, `Evidence`).
**Produces:** `requirementsFor(component, brief)`; `buildOptions(input: { brief; components; candidatesFor: (needs) => Candidate[]; now }): BlueprintOption[]`; `estimateMonthly(...)`; `buildGraph(option)`; `checkGrounding(text, evidence): string[]` (problems).
- [ ] Failing tests: payments-only project → one option, no models, "no AI spend"; summarization + chat with one capable cheap model → `cheapest` uses one model for both; profiles pick per their rule (fixture candidates); identical profiles merge; a need with no candidate yields an explicit gap; costs match hand-computed exact values from assumptions; assumptions list origins (stated vs assumed); `checkGrounding` flags a price not in evidence and passes one that is; graph has app → component (depends_on), component → model (calls), model → provider (costs_through).
- [ ] Implement; commit `feat(blueprint): options, costs and graph from registry facts`.

### Task 3: Storage and graph queries
**Files:** `packages/db/src/schema/architectures.ts`, migration, schema test; `apps/api/src/modules/blueprint/store.ts` (+ integration test); export/deletion coverage.
**Schema:** `architectures(id, workspace_id, project_id, brief_version, generation, profile, title, summary jsonb, created_at)`; `architecture_nodes(id, architecture_id, workspace_id, key, kind, label, ref jsonb, props jsonb)`; `architecture_edges(id, architecture_id, workspace_id, from_key, to_key, kind)` with composite foreign keys to the architecture and its workspace and `(architecture_id, key)` unique.
**Produces:** `saveGeneration`, `latestGeneration`, `dependents(architectureId, key)`, `costliest(architectureId)`.
- [ ] Failing tests: generations increment and old ones remain; dependents of a model node are the components calling it; costliest returns the component with the highest estimate; cross-workspace invisible; export and deletion cover architectures.
- [ ] Implement; commit `feat(blueprint): versioned architecture graphs`.

### Task 4: Blueprint API
**Files:** `apps/api/src/modules/blueprint/routes.ts` (+ integration test).
**Routes:** `POST /v1/projects/:id/blueprint` (confirmed projects only, else 409 `not_confirmed`) → new generation; `GET /v1/projects/:id/blueprint` (latest, with the brief version it used and whether the brief changed since); `GET /v1/projects/:id/blueprint/:architectureId/dependents?key=`.
- [ ] Failing tests: generate on a confirmed fixture-backed project returns ≥ 1 option with evidence and a graph; draft → 409; regenerate after an edit → generation 2 and `briefChanged` false; GET after a later edit → `briefChanged` true; other workspace 404.
- [ ] Implement; commit `feat(api): architecture blueprints`.

### Task 5: Blueprint in the web app
**Files:** `apps/web/components/blueprint/{options,decision-table,diagram}.tsx` (+ tests), project page section, e2e in `projects.spec.ts`.
**Behaviour:** after confirming, "Design architecture options"; tabs per option with its criterion in words, monthly estimate range, decision table (component · choice · why · evidence chips linking to model pages · monthly estimate), gaps stated, assumptions list, SVG diagram (app → components → models) with text alternative; "Brief changed since — regenerate" notice.
- [ ] Failing tests: decision table shows evidence links and the estimate label; diagram has a text alternative listing every edge; e2e: confirm → design → see options and a model link.
- [ ] Implement; verify (axe, overflow, screenshots); commit `feat(web): architecture blueprint`.

### Task 6: Documents, merge
- [ ] ADR (rule-based profiles without quality claims; direct-provider filter; assumption table); KNOWN_ISSUES (no quality data; hosting cost for open weights not included; embeddings/OCR services not yet in the registry); PROJECT_STATE; TEST_STATUS; CI; merge.
