# Project state

_Last updated: 2026-12-12_

## Where we are
- Discovery complete; product direction, architecture and private-beta strategy **approved by the founder on 2026-12-02**.
- Approved design: [`docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md`](docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md).
- **Slice 0 (Foundation) complete**: all checks pass locally and in CI (see `TEST_STATUS.md`).
- **Slice 1 (Brand & design system) complete**: the founder chose **A · Focus**. Brand assets, design tokens, the welcome screen with its entrance and a working prompt are built, reviewed against the MotionSites rubric and verified (see `TEST_STATUS.md`). Brand guidelines: [`docs/brand/README.md`](docs/brand/README.md).
- **Slice 2 (Accounts & privacy foundation) complete:** invite-only sign-in with emailed codes (Google/GitHub ready once configured), waitlist and admin invites, personal workspaces with drafts that follow you, privacy consent, data export and account deletion. Verified locally and in CI (see `TEST_STATUS.md`); threat model in [`docs/security/threat-model.md`](docs/security/threat-model.md).
- **Slice 3 (Registry & ingestion) complete:** ~10k real model offerings from models.dev and LiteLLM (both MIT), ingested daily by the worker or on demand (`pnpm registry:ingest`). Every value keeps its source, first-seen and last-confirmed dates; history is never overwritten; sources that disagree open disputes that an admin settles on `/admin/registry` with an official link. Verified locally and in CI (see `TEST_STATUS.md`).
- **Slice 4 (Provider layer, spend guard & chat) complete:** signed-in people chat with Omniop (Gemini 3.5 Flash-Lite through a provider-independent layer) with streaming, stop, regenerate, edit, copy, search and feedback; every AI call reserves its worst-case cost first, so the USD 10 monthly cap cannot be passed; admins see spend and can pause AI. Verified with real Gemini calls (see `TEST_STATUS.md`).
- **Product evolution (2026-12-03):** Omniop is sharpened into an evidence-backed AI Architecture Intelligence Platform (Blueprint, ProofLab, Unit Economics, Stack Watch, Build Handoff) on top of what is built; nothing is rebuilt (ADR-034, spec §12, re-cut roadmap in `IMPLEMENTATION_PLAN.md`).
- **Slice 5 (Model Explorer) complete:** signed-in people search, filter (price, context, modality, tool use, reasoning, open weights, retired) and compare ~10,800 models at `/models`; every value shows its status, sources and dates, disputes are shown rather than guessed, and filters say what they hid. Capability and lifecycle fields and a current-values table were added to the registry for Blueprint to reuse.
- **Slice 6 (Project intelligence) complete:** a description (from `/projects` or the welcome prompt's Plan mode) becomes a validated, versioned brief through one guarded model call; facts show whether you said them, Omniop assumed them, or you answered or edited them; at most five skippable questions; every part of the project gets a reasoned "Do I even need AI?" verdict. Live baseline: 0 unusable replies, 91 % capability recall on 12 labelled descriptions.
- **Slice 7 (Architecture Blueprint) complete:** a confirmed project gets architecture options (cheapest working, balanced, most capable on paper, privacy-first when data is sensitive), each a stated rule over registry facts with no model call; every model choice links to its evidence page; monthly costs are exact estimates from listed assumptions, shown as a range; gaps are stated, never filled; each design is a stored, versioned graph with a diagram and "what depends on X" queries (ADR-038, KI-46–49).
- **Slice 8 (Unit Economics) complete:** each option shows its monthly running cost, revenue and margin at 100, 1,000, 10,000 and 100,000 people, and where it breaks even, from the person's own price, paying share, payment fees and hosting (never guessed); what-ifs for twice the usage, AI price changes and cache reuse recalculate instantly with exact maths (ADR-039, KI-50–51).
- **Slice 9 (ProofLab) complete:** people add their own Google, Anthropic or OpenAI key (checked, encrypted, never shown again), save up to 20 private examples with how to check each answer, and run the models from their options (or any runnable priced model) under strict caps with cost confirmation; Omniop measures what passed, how fast, tokens and **cost per correct answer**, and people can override each verdict (ADR-040, KI-52–57). Checked live on Gemini.
- **Slice 10 (Stack Watch) complete:** a project watches one architecture option; after every daily catalog update (or "Check now") Omniop compares only that option's models with what was saved and explains each change that touches it (price up or down, price unconfirmed, retiring, retired, removed) with the parts affected, whether it still works, monthly cost at saved and today's prices, and what the same rule picks today; people keep the new prices or design again; unrelated changes raise nothing (ADR-041, KI-58–61).
- **Slice 11 (Build Handoff) complete:** approving an option creates a numbered, unchangeable package for developers and AI coding tools: a plain-language Decision Receipt, requirements, architecture, a Mermaid diagram, tech stack, implementation plan, API inventory, data design, cost assumptions with sourced evidence, testing strategy, and instructions for Claude Code, Codex and Cursor. It downloads as a zip or JSON, with a printable receipt (save as PDF). Nothing is invented: unknowns are marked "To decide" (ADR-042, KI-62–65).
- **Slice 12 (Commercial private beta) complete:** security hardening (strict web headers, guards before validation, sign out of other devices, suspension), admin tools (people, system status with request metrics, feedback inbox), a first-run guide and in-app feedback, one free "Private beta" plan with daily limits (nothing charges anyone), container images built in CI, a smoke check, and a sourced staging plan awaiting approval (ADR-043, KI-66–70).
- **All twelve planned slices are built.** Omniop is ready for a private beta **once the founder approves and creates staging** (about USD 21 a month, `docs/operations/staging-plan.md`). It is not ready for the public: that needs real users, legal pages, payments, an email provider and the items in KNOWN_ISSUES.
- **Launch readiness (branch `slice/13-launch-readiness`, 2026-12-10):** technical status details are private in production (KI-14); the API will not start in production without `KEY_ENCRYPTION_KEY`, which can now be rotated (`pnpm vault:rewrap`, KI-54, ADR-044); 23 disputed prices were checked on official pages and settle automatically after every ingest (ADR-045). Ideally run the opt-in live ProofLab test with Anthropic and OpenAI keys you approve (KI-56).
- **Founder track (not blocking engineering):** the validation programme (10–15 interviews, 5 real project analyses, 3 small teams); Omniop cannot do the outreach itself.
- **Founder actions before real sign-ins** (none urgent, nothing paid yet): choose an email provider (cost estimate first, KI-22); optionally create Google and GitHub OAuth apps (free, KI-24); see "Accounts in production" in `DEPLOYMENT_GUIDE.md`.
- **Home page as an experience (branch `slice/21-immersive-home`, ADR-058):** first screen = living mark + name + tagline, story on scroll, the prompt at the end; `COLLABORATION.md` holds the shared rules for both founders and their AI sessions. Opened as a pull request for the co-founder to review.
- **Live on Google Cloud Run (2026-12-12):** `https://omniop-185038772887.asia-southeast1.run.app` is up and healthy; GitHub sign-in is set up (KI-99). The satin home page and Lens mark (ADR-056) are merged and fixes the home page's free-plan privacy claim; redeploy with `cd ~/Omniop-Ai && git checkout main && git pull --ff-only origin main && bash deploy/cloud-run.sh`.
- **Free launch ready (branch `slice/16-free-hosting`, 2026-12-11, ADR-047):** the founder chose ₹0 hosting: one free Render service (`render.yaml`), Neon free, Gemini free tier with honest privacy copy (`AI_PROVIDER_TIER=free`), GitHub/Google sign-in. Steps: [`docs/operations/launch-guide.md`](docs/operations/launch-guide.md). The paid setup below is kept in `docs/operations/render-paid.yaml`.
- **Public launch ready to deploy (branch `slice/15-public-launch`, 2026-12-10):** email through Resend, open sign-up (`SIGNUP_MODE=open`), privacy policy and terms, and a Render Blueprint (`render.yaml`) with deploy-time database setup. The founder follows [`docs/operations/launch-guide.md`](docs/operations/launch-guide.md): domain, Neon, Resend, Gemini key with billing, Render (about USD 21 a month). Legal drafts need a lawyer's review (KI-74).
- **Known-issues fixes (branch `fix/known-issues`, 2026-12-11):** database timeouts (KI-9), rate limits shared through PostgreSQL in production (KI-13/21, ADR-048), a list of signed-in devices (KI-25), ProofLab runs that survive restarts (KI-55, ADR-049), LiteLLM confirming tool use and reasoning (KI-40), live evaluations under the spend guard (KI-45), partial replies saved while streaming (KI-38), highlighted code (KI-36) and Firefox/WebKit end-to-end jobs (KI-19). Waiting for review and CI; WebKit is checked only in CI (KI-80).
- **Chat looks things up (branch `slice/17-chat-tools`, on `fix/known-issues`, 2026-12-12, ADR-050):** the chat searches the model catalogue, reads a model's facts and works out costs exactly, quoting each price with its source and date. Not yet tried with the real Gemini API (KI-84).
- **Omniop in coding tools (branch `slice/17-chat-tools`, 2026-12-12, ADR-051):** developers make a personal access key on their account page and connect Claude Code, Cursor or any MCP tool to `/api/v1/mcp`, which offers the catalogue look-ups and exact cost estimates (no AI is called). First paying users: developers (co-founder decision, 2026-12-12).
- **Projects planned in the chat (branch `slice/18-chat-planning`, on `slice/17-chat-tools`, 2026-12-12, ADR-053):** describing an idea on the home page opens the project's conversation, which asks one or two questions at a time, saves answers into the project, and designs the options in the chat on request (same rules and quota as the project page). The project page and its form are one click away. Needs a real AI to hold the conversation; not yet tried with Gemini (KI-84, KI-88).
- **Free hosting on Google Cloud Run (branch `slice/19-cloud-run`, 2026-12-12, ADR-054):** the co-founder chose Cloud Run + Neon for a ₹0 launch. One command in Cloud Shell (`bash deploy/cloud-run.sh`) builds and publishes Omniop. A daily scheduled call refreshes model prices. Guide: [`docs/operations/cloud-run-guide.md`](docs/operations/cloud-run-guide.md). Not yet run on a real project (KI-91). Before launch: merge PRs #1–#4, test the AI for real with a key (KI-84, KI-88), and have the legal pages reviewed (KI-74).
- **Admin work waiting:** prices are done except Gemini 2.5 Pro, left disputed on purpose (KI-71); 6 token limits were settled from official pages; 134 have no official figure and stay disputed (KI-73).

## Slice status
| # | Slice | Status |
|---|---|---|
| 0 | Foundation | **Done** (2026-12-02) |
| 1 | Brand & design system | **Done** (2026-12-02) |
| 2 | Accounts & privacy foundation | **Done** (2026-12-02) |
| 3 | Registry & ingestion | **Done** (2026-12-02) |
| 4 | Provider layer, spend guard & chat | **Done** (2026-12-03) |
| 5 | Model Explorer | **Done** (2026-12-03) |
| 6 | Project intelligence | **Done** (2026-12-03) |
| 7 | Architecture Blueprint | **Done** (2026-12-03) |
| 8 | Unit Economics | **Done** (2026-12-03) |
| 9 | ProofLab | **Done** (2026-12-03) |
| 10 | Stack Watch | **Done** (2026-12-10) |
| 11 | Build Handoff | **Done** (2026-12-10) |
| 12 | Commercial private beta | **Done** (2026-12-10) |

## What exists now
- Monorepo (pnpm + Turborepo) with shared packages: `config` (validated environment), `observability` (redacting logger), `contracts` (health and error schemas), `db` (PostgreSQL client, health checks, lock-serialized migrations).
- `apps/api`: Fastify API with liveness/readiness, request ids, security headers, rate limiting, one error contract, OpenAPI, graceful shutdown.
- `apps/worker`: pg-boss worker with a scheduled heartbeat job.
- `packages/brand`: the Focus mark's geometry, SVG rendering and an asset generator (SVGs, PNGs, favicon, outlined wordmark and lockup); `packages/ui`: design tokens for both themes with contrast tests.
- `apps/web`: the welcome screen (Focus entrance, plain-language prompt with two modes, examples, honest status; the draft is kept on the device), dark/light theme without a flash, brand header, and the system status page at `/status`. Planning and chat themselves arrive in Slices 4 and 7.
- Accounts (Slice 2): Better Auth inside the API with emailed codes and an invite gate; waitlist and admin invites (`/admin`); personal workspaces; `/account` with the privacy switch, data download and deletion; a mail package whose only transport so far is a development mailbox.
- Registry (Slice 3): `@omniop/registry` (exact price maths, source parsers, observation diff, disputes, value resolution, read queries); daily `registry.ingest` worker job and CLI; `GET /v1/registry/offerings`; admin runs and dispute queue at `/admin/registry`.
- AI (Slice 4): `@omniop/providers` (one `ModelProvider` interface; Gemini adapter on the official SDK; a scripted fake for tests), `@omniop/spend` (exact money maths, registry pricing, the spend guard and `ai_spend_ledger`); chat API with server-sent events; `/chat`; admin spend panel with a pause switch.
- Explorer (Slice 5): registry capability and lifecycle fields, `registry_current` (derived current values), explorer queries and API (`/v1/models`, model detail, compare), `/models`, model pages and comparison.
- Project intelligence (Slice 6): `@omniop/intelligence` (capability vocabulary, verdict rules, questions, validated extraction, edit marking, evaluation set); projects and versioned briefs per workspace; `/v1/projects`; `/projects` pages; welcome Plan mode opens a project.
- Blueprint (Slice 7): `candidateModels` in `@omniop/registry`; `@omniop/blueprint` (profiles, exact costs, graph, grounding check); `architectures` tables with graph queries; `/v1/projects/:id/blueprint`; the "Architecture options" section on project pages.
- Unit economics (Slice 8): `@omniop/economics` (exact costs, margins, break-even, what-ifs); `project_economics` per project; `/v1/projects/:id/economics`; the "Running costs and margins" section on project pages.
- ProofLab (Slice 9): key vault (envelope encryption), Anthropic and OpenAI adapters, `@omniop/prooflab` (checks, run planning, summaries), keys, examples and runs APIs with a bounded in-process runner, and the "Test on your own examples" section.
- Stack Watch (Slice 10): `@omniop/watch` (change detection, cost impact, watched options and alerts), catalog facts per offering, the worker re-check after each ingest, `/v1/projects/:id/watch`, and the "Watch for changes" section.
- Build Handoff (Slice 11): `@omniop/handoff` (deterministic documents from a frozen snapshot), `handoffs` versions, `/v1/projects/:id/handoffs` with zip and JSON downloads, the "Hand off to build" section and the printable receipt page.
- Private beta operations (Slice 12): suspension and session controls, admin people/system/feedback, plans and quotas, request metrics, Dockerfile (api, worker, web, migrate), `scripts/smoke.sh`, `docs/operations/staging-plan.md`.
- CI on every push: lint, typecheck, unit, integration (PostgreSQL 17 + pgvector), builds, end-to-end, dependency audit.

## Budget and commitments
- AI API spend to date: about **USD 0.06** of the USD 10/month cap at list price: USD 0.0056227 in the spend ledger (two live chat replies) plus about USD 0.05 for adapter-level tests and extraction evaluations and USD 0.00015 for the ProofLab live check, outside the guard (KI-45). Gemini's free tier may make the real bill lower (KI-35).
- Paid services: none. Domains/trademarks: none.

## Environment notes
- Development happens in a temporary cloud container; **everything is committed and pushed**. `main` receives verified slices; work happens on `slice/*` branches pushed after every step.
- Gemini API is connected in the development environment (proxy-injected key; never stored in the repo).
- Local PostgreSQL 16 + pgvector 0.6 via `scripts/dev-db.sh` (no Docker daemon in the container). CI uses PostgreSQL 17 + pgvector.

## How to resume
1. Read `CLAUDE.md`, then this file, then `IMPLEMENTATION_PLAN.md`.
2. `pnpm install && ./scripts/dev-db.sh`, create `.env` (see `DEPLOYMENT_GUIDE.md`), then `pnpm check`. After a container restart, run `./scripts/dev-db.sh` again (local PostgreSQL does not restart on its own).
3. Start the next slice by writing its plan in `docs/superpowers/plans/` and a `slice/<n>-<name>` branch.
