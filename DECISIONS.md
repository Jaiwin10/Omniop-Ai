# Architecture decision log

Each entry: context → decision → alternatives → consequences. Never edit a past decision silently; add a new entry that supersedes it.

## ADR-001 · Product wedge: project-level architecture intelligence (2026-12-02, accepted)
**Context:** Catalogs/leaderboards, routing gateways and evaluation platforms are crowded and consolidating; no tool found models a whole architecture's cost end-to-end with provenance and re-evaluation.
**Decision:** Compete on project-level architecture decisions, whole-stack cost, traceable evidence and Stack Watch. Routing and evaluation are internal capabilities only; the Model Explorer is supporting.
**Consequences:** The registry's data quality is the core asset and the main operating cost.

## ADR-002 · Modular monolith API + worker + Next.js web (2026-12-02, accepted)
**Alternatives:** microservices (premature); Next.js route handlers only (weak boundaries, engines hard to share with workers and a future public API).
**Consequences:** Three deployables; pure engines in packages shared by API and worker.

## ADR-003 · Hybrid recommendations: LLMs interpret and explain, code decides (2026-12-02, accepted)
**Decision:** LLMs extract requirements and write explanations; deterministic code filters, scores, calculates and validates against the registry. A grounding validator rejects explanations that mention anything not in the recommendation object.
**Alternatives:** single LLM prompt (unverifiable); pure rules (brittle with natural language).

## ADR-004 · Observation-based registry with offerings and disputes (2026-12-02, accepted)
**Decision:** Every external fact is stored as an observation (source, snapshot, field, value, context, time). Resolved records use source precedence and freshness; history is never overwritten; disagreements create disputes. Models are distinguished from **offerings** (a model served by a specific provider/host), because prices and availability differ by host.
**Consequences:** More schema up front; correct pricing context and auditability by construction.

## ADR-005 · PostgreSQL + pgvector; Drizzle ORM 0.45 core query builder (2026-12-02, accepted)
**Context:** Drizzle 1.0 is a release candidate (`1.0.0-rc.6`); `latest` is 0.45.4. 1.0 removes Relational Queries v1.
**Decision:** Use Drizzle 0.45 stable with the core SQL-like query builder (no Relational Queries v1) to keep the 1.0 upgrade small. Full-text search first; vectors only where they measurably help.
**Alternatives:** Prisma (less SQL control), Kysely (no schema/migration tooling of its own).

## ADR-006 · pg-boss on PostgreSQL for jobs; no Redis in v1 (2026-12-02, accepted)
**Context:** The directive suggests BullMQ/Redis "or an equivalent supported tool". Job volume in the beta is low (ingestion schedules, re-evaluation, exports).
**Decision:** pg-boss 12 (actively maintained) on the existing Postgres. Add Redis only on a measured need (high-rate limiting, caching).
**Consequences:** One fewer stateful service to pay for, secure and back up.

## ADR-007 · Provider adapters on official SDKs behind Omniop's own interface (2026-12-02, accepted)
**Decision:** `ModelProvider` interface owned by Omniop; one adapter per provider using its official SDK (`@google/genai`, `@anthropic-ai/sdk`, `openai`), plus an OpenAI-compatible adapter for the long tail (never used for Anthropic models).
**Alternatives:** Vercel AI SDK (fast start, but an extra fast-moving major-version dependency in the hottest path, and provider-specific features flattened).

## ADR-008 · Spend guard with a hard monthly cap (2026-12-02, accepted)
**Decision:** Every AI call passes a pre-flight worst-case cost check and records actual usage in a ledger. Default hard cap USD 10/month (`AI_MONTHLY_HARD_LIMIT_USD`), per-user daily quotas, kill switch. When the cap is reached calls are refused, never silently rerouted.

## ADR-009 · TypeScript 6.0.3, not 7.0 (2026-12-02, accepted)
**Context:** TypeScript 7.0 (the native rewrite) is `latest`, but `typescript-eslint` 8.74 supports `typescript <6.1.0`, and framework tooling relies on the JavaScript compiler API.
**Decision:** Pin TypeScript 6.0.3 across the monorepo. Revisit when the ecosystem supports 7.x.

## ADR-010 · Biome for linting and formatting (2026-12-02, accepted)
**Decision:** Biome 2.6 (one fast tool, no TypeScript-compiler dependency, accessibility and React rules included). Type checking is done by `tsc`.
**Alternatives:** ESLint + typescript-eslint + Prettier (more plugins, more configuration, TypeScript version coupling).

## ADR-011 · Better Auth for authentication (2026-12-02, accepted)
**Decision:** Self-hosted Better Auth 1.7 with database sessions, email/password, Google/GitHub sign-in and the organizations plugin (enabled when teams arrive).
**Alternatives:** Clerk (faster start, per-user pricing, lock-in).

## ADR-012 · Managed hosting, portable by design (2026-12-02, accepted)
**Decision:** Vercel (web), a managed container host for API and worker (Render, Railway or Fly, chosen on value with founder cost approval), Neon PostgreSQL. Everything containerized; no Kubernetes.

## ADR-013 · USD canonical, display currency and i18n-ready UI (2026-12-02, accepted)
**Decision:** Provider prices stored in their native currency (USD); display currency converted with dated FX observations. UI strings live in a message catalog from the first screen; locale-aware formatting.

## ADR-014 · Git workflow (2026-12-02, accepted)
**Decision:** `main` receives only verified slices. Development on `slice/<n>-<name>` branches, committed and pushed after every meaningful step because the development environment is temporary.

## ADR-015 · Local PostgreSQL 16 vs CI/production 17 (2026-12-02, accepted)
**Context:** The development container has no Docker daemon and its package mirror offers PostgreSQL 16 with pgvector 0.6.
**Decision:** Local development on PostgreSQL 16; CI on PostgreSQL 17 + pgvector to match Neon. Avoid version-specific SQL features until production is pinned.

## ADR-016 · Node runtime (2026-12-02, accepted)
**Decision:** `engines.node >=22.12`; CI and production on Node 24 LTS. Revisit Node 26 LTS once hosting providers support it.
