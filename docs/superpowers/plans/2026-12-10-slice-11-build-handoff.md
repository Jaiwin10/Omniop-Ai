# Slice 11: Build Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A person approves one architecture option and gets a versioned, coding-agent-ready package: a Decision Receipt (what was decided, when, by whom, on what evidence) and ARCHITECTURE, PROJECT_REQUIREMENTS, TECH_STACK, IMPLEMENTATION_PLAN, SYSTEM_DIAGRAM, API_INVENTORY, DATABASE_DESIGN, COST_ASSUMPTIONS and TESTING_STRATEGY documents, plus instructions for Claude Code (`CLAUDE.md`), Codex (`AGENTS.md`) and Cursor (`.cursor/rules/omniop.mdc`), downloadable as a zip of Markdown, as JSON, and as a printable receipt (save as PDF from the browser).

**Architecture:**
- `@omniop/handoff` (pure): `buildHandoff(snapshot) → { path, content }[]`, deterministic, snapshot-tested.
- A **handoff snapshot** is frozen at approval: brief and version, components, the approved option and assumptions, catalog evidence for each chosen model (values, sources, dates), the person's economics figures with the cost table, the latest ProofLab summary and examples, and the Stack Watch state. Stored in `handoffs` (workspace-scoped, numbered versions); documents are regenerated from it, so a version never changes.
- The API zips files with `fflate` (0.8.3); the web app shows the files, downloads the zip and JSON, and offers a printable receipt page.

**Spec:** spec §12 (Build Handoff), ADR-034, ADR-038–041; CLAUDE.md (no invented facts; sources and dates).

## Global Constraints
- **No invented keys, endpoints, integrations or schemas.** What Omniop knows is stated with its evidence; what it does not know is listed under "To decide" (e.g. tables, hosting, third-party endpoints). Integrations are only those the person named. Provider SDKs are named only where Omniop has used them officially (`@google/genai`, `@anthropic-ai/sdk`, `openai`); others say "the provider's official SDK".
- **Versions and sources in every document:** a header with project title, brief version, design generation, handoff version and approval date; prices with their sources and last-confirmed dates.
- **Secrets:** never included (keys are never in the snapshot); agent instructions tell the agent to read keys from environment variables and never commit them.
- **Plain language** in the receipt; technical detail in the other documents.

## Review Focus
1. Nothing in the package is a fabricated fact → snapshot review + test that integrations equal the brief's.
2. No secret or key ever appears → test against a workspace with a ProofLab key.
3. A version is immutable after later edits to the brief or prices → T2 test.
4. Unknown facts are "To decide", not guessed → T1 tests.
5. Other workspaces cannot read or download → T2 test.

---

### Task 1: Contracts and generator (pure)
**Files:** `packages/contracts/src/handoff.ts`; `packages/handoff/src/*` + snapshot tests.
- [ ] Failing tests: the full file list; header with versions; evidence with sources and dates; integrations only from the brief; "To decide" items; conventional parts have no model; ProofLab summary only when present; agent files point to the documents and forbid committing secrets; deterministic output (snapshot).
- [ ] Implement; commit `feat(handoff): coding-agent package from an approved option`.

### Task 2: Storage and API
**Files:** schema `handoffs.ts`, migration, schema test; `apps/api/src/modules/handoff/{snapshot,routes}.ts` + integration test; export.
**Routes:** `POST /v1/projects/:id/handoffs` (`{ architectureId }`, confirmed projects only), `GET /v1/projects/:id/handoffs`, `GET …/:handoffId` (files), `GET …/:handoffId/download?format=zip|json`.
- [ ] Failing tests: approve → version 1 with files; a later price/brief change leaves it unchanged, approving again gives version 2; zip contains every file; JSON round-trips; no key in any output; draft → 409; other workspace 404.
- [ ] Implement; commit `feat(api): build handoff versions and downloads`.

### Task 3: Web
**Files:** `apps/web/components/handoff/*` + tests; project section; `apps/web/app/projects/[id]/handoff/[handoffId]/page.tsx` (printable receipt); e2e.
- [ ] Failing tests and e2e (approve, see files, download zip, open receipt); axe; 390 px.
- [ ] Implement; commit `feat(web): build handoff`.

### Task 4: Documents, merge
- [ ] ADR; KNOWN_ISSUES; PROJECT_STATE; TEST_STATUS; CI; merge.
