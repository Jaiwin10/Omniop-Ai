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

## ADR-017 · Brand identity: A · Focus (2026-12-02, accepted)
**Context:** Round 1 explored three original directions (`docs/brand/concepts/`). Concentric rings read as a target; nested squares read as the letter "C".
**Decision:** A · Focus: three circles internally tangent at one point at 45° up-right, with a mint decision point; Host Grotesk + Fragment Mono; monochrome plus mint; dark-first with an equal light theme. The founder chose it by approving the recommendation ("continue").
**Consequences:** One accent with a meaning (decision, focus, primary action, confirmation). Name and trademark clearance still pending (KI-6).

## ADR-018 · Brand assets generated from code (2026-12-02, accepted)
**Decision:** `packages/brand/src/geometry.ts` is the single source of truth for the mark. A generator writes every SVG, PNG and ICO, outlines the wordmark from the font file, and writes the lockup layout as a typed module that the app header renders. Tests check the geometry and fail if the lockup module and the committed assets drift apart.
**Alternatives:** Hand-drawn assets in a design tool (they drift from the app); live text for the header wordmark (flashes in a fallback font while the web font loads).
**Consequences:** Changing the mark means changing code and regenerating; designers edit numbers, not files.

## ADR-019 · Design tokens with tested contrast (2026-12-02, accepted)
**Decision:** Colours, type, radii and motion are CSS variables (`packages/ui/src/tokens.css`) mirrored in TypeScript. A test keeps the two identical and fails the build if any text colour drops below WCAG AA (4.5:1) or focus rings and control borders below 3:1, in both themes. Tailwind utilities map onto the tokens.
**Consequences:** New colours must pass contrast before they ship; base CSS lives in cascade layers so utilities can override it.

## ADR-020 · Entrance motion: chosen before first paint, fail-safe, budgeted (2026-12-02, accepted)
**Decision:** An inline head script picks the entrance before the first paint: full on a first visit, a short fade on return visits, none with reduced motion or without JavaScript. Elements are hidden only through `animation-fill-mode`, so if animation never runs nothing is missing. The full entrance settles within 1.6 s (tested from each animation's timing). The caret flight runs only with a precise pointer and never takes focus from someone already interacting.
**Alternatives:** A React hook choosing the mode after hydration (paints the settled page, then restarts the animation).

## ADR-021 · New dependencies: a two-week cooling-off period (2026-12-02, accepted)
**Context:** Freshly published package versions are the usual vector for supply-chain attacks.
**Decision:** When adding or upgrading a dependency, prefer a release at least 14 days old unless a security fix requires a newer one. `@axe-core/playwright` is pinned to 4.14.0 for this reason (4.14.1 was 8 days old).
**Consequences:** Consider enforcing it with pnpm's `minimumReleaseAge` during hardening (Slice 13).

## ADR-022 · Sign in with emailed codes, not passwords (2026-12-02, accepted)
**Context:** The audience includes non-technical people; passwords add reset flows, reuse risk and storage obligations.
**Decision:** Email sign-in uses 6-digit codes (Better Auth email OTP: hashed, 5 minutes, 3 attempts), plus Google and GitHub when configured. No passwords are stored. Codes rather than magic links: they work across devices and survive email scanners that open links.
**Consequences:** Email sign-in needs an email provider in production (cost approval first); until then production offers Google/GitHub only and says so honestly.

## ADR-023 · Better Auth inside the API, behind the web origin (2026-12-02, accepted)
**Decision:** Better Auth 1.7.25 runs in the Fastify API on our Drizzle schema (plural table names, uuid ids). The browser only talks to the web origin: Better Auth is configured with `baseURL = WEB_ORIGIN`, `basePath = /api/v1/auth`, and the API's `/v1/auth/*` route rebuilds the public URL before handing requests over. Cookies stay first-party. Before-hooks normalize emails and report a missing email transport; every account creation passes the invite gate in the creation hook.
**Alternatives:** Auth in the Next.js app (splits identity across two servers); a hosted identity service (cost, data residency, another processor).

## ADR-024 · Our own workspace tables; organizations later (2026-12-02, accepted)
**Decision:** Every person gets a personal workspace (`workspaces`, `workspace_members` with owner/member roles) created at first sign-in. Workspace-scoped data carries a non-null `workspace_id` that cascades; a schema test forces every new table to be classified as global or workspace-scoped. The workspace always comes from the session.
**Alternatives:** Better Auth's organization plugin now (more surface than a private beta needs; can map onto these tables later).

## ADR-025 · Admins from configuration; invites keyed by email (2026-12-02, accepted)
**Decision:** Admin rights come only from `ADMIN_EMAILS`; no route can grant them. Invites are keyed by normalized email, one open invite per address, 30 days, revocable; signing in with that address (code, Google or GitHub) uses it.
**Consequences:** Changing admins needs a configuration change and restart, which is right for a small team; a role table can replace it when teams arrive.

## ADR-026 · Test databases are disposable and guarded (2026-12-02, accepted)
**Decision:** Integration tests reset their database (drop Omniop's tables and migration history, keep extensions) and refuse, before connecting, any database whose name does not end in `_test`. Integration and end-to-end tests run against `omniop_test`; `omniop_dev` keeps a developer's data.

## ADR-027 · Privacy controls record consent and export everything (2026-12-02, accepted)
**Decision:** Learning from usage is off unless the person turns it on; each change appends a consent event so choices can be shown and proven. "Download my data" returns everything stored about the person from an explicit list of safe fields (never tokens or codes). Account deletion needs the typed email and a sign-in from the last 10 minutes, and removes everything only theirs in one transaction; a test scans every column for leftovers.

## ADR-028 · The registry stores observations, never overwritten facts (2026-12-02, accepted)
**Decision:** A registry fact is an *observation*: one source's value for one field of one offering (provider × model), with `first_seen_at`, `last_confirmed_at` and the run that saw it. A run inserts a row only when a source's value changes; otherwise it moves `last_confirmed_at`. Nothing is updated in place or deleted, so price history is complete and a model a source drops keeps its last values (stale after 7 days without confirmation). Prices are exact decimal strings in USD per 1M tokens; per-token prices are converted by shifting the decimal point, never by floating-point multiplication. Fields so far: input, output and cached-input prices, context window, most input tokens, most output tokens, status.
**Alternatives:** A "current price" column updated in place (loses history and the evidence trail Stack Watch needs); floats (store artefacts such as 0.30000000000000004).
**Consequences:** Reading a value means resolving its latest observations per source (`resolveValue`): verified, agreed, single-source, disputed or unknown, plus stale. The read queries live in `@omniop/registry` so the Model Explorer reuses them.

## ADR-029 · Registry sources: models.dev and LiteLLM first (2026-12-02, accepted)
**Decision:** The first sources are models.dev's `api.json` (MIT; the broad catalog, ~10k offerings) and LiteLLM's `model_prices_and_context_window.json` (MIT outside `enterprise/`), used as a second opinion for the 13 providers its keys can be mapped to. Both are fetched daily by the worker (`REGISTRY_INGEST_CRON`, default 03:17 UTC) with a 25 MB cap, a 30 s timeout and per-entry validation; malformed entries are skipped and counted. OpenRouter's API is not called (KI-1). Hugging Face, deps.dev/npm/PyPI and OSV move to a later registry increment.
**Consequences:** Every value shown carries its source's name, licence and dates. Values that exist only in a third-party catalog are labelled single-source, never verified.

## ADR-030 · Disagreements open disputes; an admin settles them with an official link (2026-12-02, accepted)
**Decision:** When two sources' current values for the same offering and field differ (numbers by more than 0.5 % relative, text by any difference), a dispute opens; at most one is open per offering and field, and it closes itself when the sources agree again. An admin resolves a dispute by entering the value from the provider's official page with its https link; that becomes a verified observation (source `admin`) and takes precedence until a source changes after the verification, which reopens review. Disputed values are always shown as disputed, never silently picked.
**Alternatives:** Trusting one source (hides errors; the fixtures already contain a real 0.75 vs 1.25 disagreement); exact-match comparison for token counts (flags rounding noise such as 1,048,573 vs 1,048,576).

## ADR-031 · One model-provider interface; adapters use official SDKs (2026-12-03, accepted)
**Decision:** `@omniop/providers` defines `ModelProvider` (stream, generate, health) with usage in billed tokens (thinking counted as output) and failures as `ProviderError` kinds. The Gemini adapter uses the official `@google/genai` SDK (3.6.1) and keeps Gemini specifics inside: role mapping, the least thinking each generation allows (`thinkingBudget: 0` on 2.x, `thinkingLevel: MINIMAL` on 3.x), finish reasons and HTTP errors. A scripted fake provider serves tests and development only. Chat's model is configuration (`AI_CHAT_MODEL`, default `google/gemini-3.5-flash-lite`), priced from the registry.
**Context:** On 2026-12-03 Google answered "no longer available to new users" for `gemini-2.5-flash-lite` although both catalogs still list it; 3.5 Flash-Lite (USD 0.30 / 2.50 per 1M tokens, both sources agree) is the cheapest current model that works.
**Consequences:** Adding Anthropic, OpenAI or OpenRouter is a new adapter, not a change to callers. Choosing Omniop's own models from the registry and the recommendation engine arrives with Slice 9 (KI-34).

## ADR-032 · The spend guard reserves the worst case before every AI call (2026-12-03, accepted)
**Decision:** Before a call, the guard prices the model from the registry (the highest source value if disputed; unpriced models are refused), bounds input by UTF-8 bytes (a token is at least one byte) and output by `maxOutputTokens`, and reserves that worst case in `ai_spend_ledger` under a PostgreSQL advisory lock, refusing on pause, the monthly cap, the person's daily USD limit or the workflow's daily calls. After the call it records the real cost. Amounts are BigInt nano-dollars rounded up, stored as `numeric(18,9)`. A reply stopped by the person is charged at its worst case, marked as an estimate, because aborting a stream is client-side only.
**Alternatives:** Counting tokens with a provider call first (costs a round trip, still not a bound on output); checking the cap without a lock (20 concurrent calls with room for 5 let 13 through in the test).
**Consequences:** The cap can never be passed, at the price of reserving more than most calls use; settled rows replace reservations within seconds. The ledger outlives accounts so deleting one never refunds the cap.

## ADR-033 · Chat persists per workspace and streams over server-sent events (2026-12-03, accepted)
**Decision:** Conversations, messages and feedback are workspace-scoped with composite foreign keys (a message cannot point at another workspace's conversation). Replies stream as server-sent events through the web origin's `/api` proxy; guard refusals answer as JSON before any stream opens. History is linear: Edit replaces what followed, Regenerate and Try again replace the last reply. The newest messages up to 48,000 bytes are sent to the model.
**Alternatives:** WebSockets (more moving parts, no benefit for one-way streams); branching history (more UI than the beta needs).

## ADR-034 · Evolve into AI Architecture Intelligence without rebuilding (2026-12-03, accepted)
**Decision:** Following the founder's directive, Omniop's core becomes Blueprint, ProofLab, Unit Economics, Stack Watch and Build Handoff, built on what exists: the registry (now with capability, lifecycle and current-value tables) is the single source of facts; the provider layer and spend guard run every Omniop-paid call; chat hosts the project-intake workflow; workspaces own projects and architectures. Architectures are a versioned graph in PostgreSQL relational tables (no graph database). Roadmap re-cut in `IMPLEMENTATION_PLAN.md`: Blueprint (7) precedes the full economics module (8) but includes the deterministic cost core its options need; BYOK moves forward into ProofLab (9).
**Not changed:** brand, welcome experience, stack and versions, authentication, workspaces, privacy defaults, chat, provider abstraction, registry, spend guard, tests and documents.
**Consequences:** Slice 5 (Model Explorer) is finished because its current-values table and model pages are the candidate pool and evidence links Blueprint needs.

## ADR-035 · Current values in a derived table; capabilities from one source (2026-12-03, accepted)
**Decision:** `registry_current` holds each offering's resolved value per field (status, numeric value when usable, newest confirmation, number of sources). It is refreshed in the same transaction as every run and every dispute resolution, and rebuilt in about 5 s by `pnpm registry:refresh`; staleness is computed at read time. The explorer filters and sorts on it in SQL (32–115 ms on 10,788 offerings). Numeric filters admit only verified, agreed or single-source values and count what they hid. Capability fields come from models.dev only and retirement dates from LiteLLM only, so different vocabularies do not create false disputes (KI-40).
**Alternatives:** Resolving every offering in memory per request (seconds per query); a materialized view (cannot run the TypeScript resolution rules).
**Consequences:** Blueprint (Slice 7) filters candidate models with the same table and links to the same model pages for evidence.

## ADR-036 · Project intake: validated extraction, rules for verdicts and questions (2026-12-03, accepted)
**Decision:** A description becomes a `ProjectBrief` through one model call in JSON mode (the description delimited as data), validated with Zod; one repair attempt, then a plain refusal; invalid output never reaches the engines. Every fact carries its origin (`stated` only when its quote really appears in the description, otherwise `assumed`; `answered` and `edited` only from the person); briefs are versioned, never overwritten. The capability vocabulary is fixed (24 ids); "Do I even need AI?" verdicts and the at most five follow-up questions are deterministic rules, not model calls. Each project links to a chat conversation holding the description and what Omniop understood, so the existing assistant is reused. Extraction calls go through the spend guard as workflow `extraction` with their own daily limit.
**Evidence:** On 12 labelled descriptions (synthetic, in `packages/intelligence/eval/`), `gemini-3.5-flash-lite` reached 0 unusable replies, 91 % capability recall and 70 % precision against strict labels (most extras are implied accounts and data storage, marked Assumed), about USD 0.011 per 12 analyses.
**Alternatives:** Letting the model choose components and verdicts (unverifiable, costs a call each time); free-text extraction (cannot be validated).

## ADR-037 · Rate limits per person; trust only named proxies (2026-12-03, accepted)
**Decision:** The API's general and per-route limits count per signed-in person (SHA-256 of the session cookie) and, without a session, per client address. Fastify's `trustProxy` is set from `TRUST_PROXY` (empty by default), so `X-Forwarded-For` is honoured only from the web proxy's addresses. Resolves KI-39; the e2e suite runs with the default limit.
**Consequences:** Counters are still in memory per instance (KI-13); a shared store is needed before running several API instances.

## ADR-038 · Architecture options are rules over registry facts, not quality claims (2026-12-03, accepted)
**Decision:** Blueprint builds options without a model call. Each option is a stated rule over `registry_current`: cheapest working; balanced (also a reasoning mode, a context window of at least 128,000 tokens and a release in the last 18 months); most capable on paper (largest context window, then reasoning, then newest; price only breaks ties); privacy-first (open weights; only when the brief has sensitive data or a residency rule). Options that pick the same models are merged and state every rule they satisfy. Model choices come only from model makers and first-party clouds (`DIRECT_PROVIDERS`); resellers stay visible in the explorer (KI-41). Costs are exact (`@omniop/spend` maths) from listed assumptions: people a month and uses per person from the brief, otherwise 1,000 and 20, tokens per call from a documented per-capability table; shown as a range from half to twice the figure and labelled an estimate. Every USD amount in an explanation must equal a registry price of that choice, or the option is not saved. Each generation is stored as a graph (`architectures`, `architecture_nodes`, `architecture_edges`, workspace-scoped with composite foreign keys), so older generations stay readable and "what depends on X" and "what costs most" are queries.
**Alternatives:** Letting a model pick and explain options (unverifiable, costs a call, invites invented quality claims); ranking by benchmarks (Omniop holds no sourced quality data yet, KI-46).
**Consequences:** Options differ only by price, context, reasoning, recency and open weights until ProofLab (Slice 9) adds measured results; open-weight options exclude hosting cost (KI-47); needs the registry cannot price yet are shown as gaps, never filled in (KI-48).

## ADR-039 · Unit economics: the person's own business figures, one shared exact engine (2026-12-03, accepted)
**Decision:** Running cost, revenue, margin and break-even are computed by a pure package, `@omniop/economics`, with the same nano-dollar maths as the spend guard (costs round up, margins are signed). AI cost comes from the saved blueprint: calls = people × uses per person (from the brief, else the stated assumption) × the usage what-if; tokens per call and registry prices from each choice; cache reuse charges that share of input at the cached price only when the registry lists one. Hosting, other services, price, paying share and payment fees are the person's own figures, stored per project (`project_economics`, workspace-scoped); they start at zero and are labelled "not included" because Omniop has no sourced prices for them. The same engine runs in the browser (instant what-ifs) and is available to the server (Build Handoff). Break-even is the smallest audience whose exact margin is not negative, searched up to a billion people.
**Alternatives:** Default hosting or payment-fee figures (would be invented numbers); computing in the API on every keystroke (slower, same results); a model doing the arithmetic (forbidden: no LLM arithmetic).
**Consequences:** Development AI spend and calibration against real bills are deferred (KI-50); amounts are USD only (KI-51); swapping models is done by comparing options rather than a separate control.

## ADR-040 · ProofLab: people's own keys, envelope encryption, a bounded in-process runner (2026-12-03, accepted)
**Decision:** People test models with their own provider keys. A key is checked with a free model listing, then sealed with AES-256-GCM under a fresh data key, which is itself sealed with the master key `KEY_ENCRYPTION_KEY`; both are bound to the workspace and provider, so a copied row opens nowhere else. Keys are never returned, logged or exported (labels and dates only). Runs execute inside the API process, one call at a time and one run per workspace, with every cap checked before each call: at most 20 examples, 4 models, 80 calls including one retry on rate limits, unavailability or timeouts, 10 minutes, and a spend limit the person sets (USD 0.01–20). The limit is compared with the worst case before starting and with the measured cost plus the next call's worst case while running. Runs whose worst case exceeds USD 0.50, or that make more than 20 calls, need confirmation. A run snapshots its examples, models, catalog prices and limits, so it stays reproducible; restart recovery marks unfinished runs as interrupted. Answers are scored by deterministic checks first (exact, contains, JSON with fields); a person's verdict overrides; cost per correct answer is everything a model cost in the run divided by its correct answers. Spend on people's keys is theirs and is not counted against Omniop's USD 10 cap. Anthropic and OpenAI adapters use their official SDKs (`@anthropic-ai/sdk` 1.10.0, `openai` 7.60.0) with SDK retries off, so Omniop counts every attempt.
**Alternatives:** Running in the worker (sturdier, but the end-to-end tests and the private beta run without one; revisit with KI-55); storing keys in a cloud secret manager per person (a paid service); LLM judging in this slice (needs calibration data first, KI-52).
**Consequences:** Only Google, Anthropic and OpenAI can be tested (KI-53); losing the master key makes stored keys unreadable, and people add them again (KI-54).

## ADR-041 · Stack Watch: one watched option per project, facts compared after each ingest (2026-12-10, accepted)
**Decision:** A project watches one architecture option. Watching saves each of its models' catalog facts (usable prices, retirement date, deprecated status, presence). After every registry ingest the worker, or "Check now" in the API, reads facts only for watched offerings and compares them with the saved ones: price up or down (exact), price no longer confirmable, retiring within 90 days, retired, or removed. Each change has a stable key, is raised once per watch (unique key), and is resolved when it reverts or when the person keeps the new facts, which become the baseline. Impact is computed at read time: monthly cost at the saved and today's prices from the option's own calls and tokens per call (unknown when any price is unknown), the parts the changed model serves, whether the option still works, and what the option's own rule picks today, from the stored brief and today's catalog with the Blueprint engine (no model call).
**Alternatives:** Watching every option of a project (noisier; people decide on one); alerting on every registry change (irrelevant noise, the opposite of the goal); email notifications (needs the founder-approved email provider, KI-22).
**Consequences:** Alerts are seen on the project page only (KI-58); migration help is today's pick plus links to ProofLab and to designing again, not a step-by-step plan (KI-59); retirement dates come only from sources that publish them (KI-60).

## ADR-042 · Build Handoff: frozen snapshots, deterministic documents, nothing invented (2026-12-10, accepted)
**Decision:** Approving an option of the latest design freezes a handoff snapshot: the brief and its version, the parts, the option with its graph and assumptions, catalog evidence for each chosen model (values, status, sources and last-confirmed dates), the person's economics figures, the latest finished ProofLab run, and the Stack Watch state. Keys are never read. Snapshots are stored as numbered versions (`handoffs`) and never change. The documents (Decision Receipt, requirements, architecture, Mermaid diagram, tech stack, implementation plan, API inventory, data design, cost assumptions, testing strategy, `CLAUDE.md`, `AGENTS.md`, `.cursor/rules/omniop.mdc`, and the snapshot as JSON) are generated from the snapshot by a pure, snapshot-tested package (`@omniop/handoff`) with no clock, model or network. What Omniop does not know (stack, schema, endpoints, services the person named, gaps) is listed as **To decide**; SDK names are given only for providers Omniop itself uses. Downloads are a zip (`fflate` 0.8.3) or JSON; the PDF is the browser's own print of a receipt page. The web app renders the generated Markdown subset as elements, never as HTML.
**Alternatives:** Asking a model to write the documents (unverifiable, could invent facts, costs money); server-side PDF rendering (a headless browser or another dependency for one page).
**Consequences:** Documents are as specific as the facts Omniop holds; schema and endpoint design stay with the team (KI-62); a handoff is only possible from the latest design (KI-63).

## ADR-043 · Private beta operations: guards before validation, suspension, one free plan, containers, sourced staging plan (2026-12-10, accepted)
**Decision:** (1) Every API route's guards (signed in, admin, same origin) run before input validation, so a refused caller learns nothing about what a route accepts; a test walks every `/v1/admin/*` route as a non-admin. (2) Admins can suspend people (table `user_suspensions`): their sessions end, every sign-in method is refused at session creation, and a surviving session is ignored; admins themselves come from configuration and cannot be suspended. "Sign out of all other devices" uses the sign-in library's own endpoint. (3) The web app sends a strict content security policy and related headers; scripts allow inline code because Next's bootstrap and the no-flash theme script need it (nonces would force every page to render dynamically). (4) One free "Private beta" plan (`workspaces.plan`, `PLANS`) with limits on projects, designs, test runs and handoffs per UTC day; refusals explain the limit and start nothing; no billing provider and nothing that charges anyone. (5) Request metrics count by route pattern only, in memory, for the admin System panel. (6) Feedback is personal data: exported, deleted with the account, never logged. (7) One Dockerfile with api, worker, web and migrate targets, built in CI; a smoke script for any deployed copy; a staging plan whose every price has a source and retrieval date, awaiting the founder's approval.
**Alternatives:** Per-route guard placement (easy to get wrong); deleting suspended users (loses their data); a metered paid plan now (needs payments approval); a separate metrics service (a paid service).
**Consequences:** See KI-66–70. Nothing is deployed or bought; staging waits for approval of about USD 21 a month.

## ADR-044 · Launch readiness: private status details, required and rotatable key-encryption key (2026-12-10, accepted)
**Context:** Before a public launch, readiness answers showed latencies and the pgvector version, the OpenAPI description was public (KI-14), the API could start in production without `KEY_ENCRYPTION_KEY`, and the master key could not be rotated (KI-54).
**Decision:** In production, `/v1/health/ready` returns only pass or fail per check and `/v1/openapi.json` is not served; `/v1/admin/system` gives admins the full check details and whether the key vault is configured (never the key). The API (not the worker) refuses to start in production without `KEY_ENCRYPTION_KEY`. Each sealed key carries `keyId`, the first 16 hex characters of SHA-256 over a domain label and the master key; retired keys listed in `KEY_ENCRYPTION_KEY_PREVIOUS` only open and re-wrap. `pnpm vault:rewrap` re-wraps each stored data key under the current key without touching the secret's ciphertext, row by row, printing counts only; secrets sealed before key ids are tried against every known key. Render's Blueprint `generateValue: true` produces a base64-encoded 256-bit value, the format the key needs, so it can be generated without anyone handling it.
**Consequences:** A leaked or routine-expired key can be replaced without people re-adding their keys. Losing every copy of the key is still unrecoverable, so a backup in a password manager is part of the runbook. Monitoring that needs check details uses the admin endpoint.

## ADR-045 · Checked prices live in the repository and settle disputes only as checked (2026-12-10, accepted)
**Context:** Disputes settled by an admin in one database are lost when another environment (a fresh production database) ingests the catalog; 26 price disputes were open, mostly because one source quotes a discounted price (DeepSeek off-peak, DeepInfra promotions) and the other the standard one.
**Decision:** Prices checked on a provider's official page are recorded in `packages/registry/src/verified.ts` with the page, the check date, a note and the source values seen at the time. After every ingestion (worker and `pnpm registry:ingest`) each entry settles the matching open dispute through the same path as an admin, with no person recorded, only when the dispute's source values are exactly those seen and the check is at most 90 days old; otherwise the dispute waits for a person. The checked value is the standard price (peak, list), so forecasts are not too low (KI-72). A price with no single true value (a shut-down model now billed as another model, KI-71) is not settled.
**Token limits (same day):** the list also holds token limits stated on official pages; where a page gives a default and a special-mode maximum (Gemini 4 "long decode"), the default is recorded and the note names the maximum. **Consequences:** Every environment shows the same verified prices with their evidence; a source moving after a check reopens the question instead of being overruled by an old check; checks expire and must be redone. Counts are logged; the list is reviewed in code review.

## ADR-046 · Public launch on Render: open sign-up, Resend email, private API, deploy-time database setup (2026-12-10, accepted)
**Context:** The founder asked to put Omniop online for anyone to use, with corrections afterwards.
**Decision:** Hosting is a Render Blueprint (`render.yaml`): a public web service, the API as a private service reachable only from the web service, and a background worker, in Singapore, deploying only when CI passes. Each has its own Dockerfile in `deploy/` because Render cannot choose a build target; the web image receives the API's private host name as a build argument because Next.js fixes its /api proxy target at build time. Migrations run in pre-deploy steps (API: `migrate.js`; worker: `predeploy.js`, which then refreshes the catalog without blocking the deploy). Email goes through Resend's official SDK. `SIGNUP_MODE=open` lets anyone sign up (still rate-limited; suspension still applies); invite-only stays the default. Plain-language privacy policy and terms are linked from every page and from sign-in. Secrets are prompted once by Render or generated by it; none are in the repository.
**Consequences:** The founder's work is accounts and pasting values (launch guide). The API has no public address, so smoke checks go through the site's /api. The legal pages need a lawyer's review (KI-74); the Blueprint is untested on a live account until the first deploy (KI-75).

## ADR-047 · Free launch: one free Render service, GitHub/Google sign-in, honest free-AI privacy copy (2026-12-11, accepted by the founder)
**Context:** The founder decided to launch for ₹0: no domain, no paid hosting, no billing on the Gemini key. Render's free plan has only web services (no private services, background workers or pre-deploy steps); free email cannot reach strangers without a domain; Google's free Gemini plan may use prompts to improve its products, which contradicts the approved "never used for training" privacy default.
**Decision:** `render.yaml` now creates one free web service: a single image runs migrations, the API (loopback only) and the web app, and refreshes the catalog on start when it is over 20 hours old; if the API or web app stops, the container exits for Render to restart it. Sign-in is by GitHub and Google OAuth (already supported); the sign-in page hides email when it is not set up. `AI_PROVIDER_TIER=free` switches the privacy policy, the account page and a notice on chat and project pages to say plainly that Google may use what is sent to the AI and to ask people not to include sensitive information. This supersedes the "never used for training" default for the free deployment only; `paid` restores it. The paid Blueprint (ADR-046) is kept in `docs/operations/render-paid.yaml`.
**Consequences:** ₹0 running cost with honest copy, at the price of sleep delays, lagging catalog refreshes (KI-77), weaker AI privacy and free-tier limits (KI-78) and no email sign-in (KI-79).

## ADR-048 · Rate-limit counters in PostgreSQL (2026-12-11, accepted; amends ADR-037)
**Decision:** With `RATE_LIMIT_STORE=postgres` (the production default) the API's general and per-route limits (`@fastify/rate-limit` store) and Better Auth's sign-in limits (custom storage) share one `rate_limits` table of fixed windows, each hit a single atomic upsert on the database clock. Route limits are named by method and URL; auth keys are prefixed. A counter that cannot be reached allows the request and logs it, because an outage already fails readiness. Local development and tests keep in-memory counters by default. Resolves KI-13 and KI-21.
**Alternatives:** Redis (a new paid or self-run service; the interface allows swapping later); sticky sessions (do not cover sign-in limits per address).
**Consequences:** One extra statement per API request (KI-82); expired windows are pruned by the API at most once a minute.

## ADR-049 · ProofLab runs move between API instances under a lease (2026-12-11, accepted; amends ADR-040)
**Decision:** Runs still execute in the API, one call at a time, but each run is held under a lease (`proof_runs.lease_owner`, `lease_expires_at`, 3 minutes) renewed before every call. Every API instance polls every 5 seconds and claims runs whose lease is free or lapsed (`for update skip locked`), resuming at the first unfinished example; a stopping instance aborts its calls and releases its leases so another resumes at once. Before each call the run's spent amount is raised by that call's worst case and corrected after, so a crash can only overstate spend. Cancels nobody finished are closed by the poller. Replaces "restart recovery marks unfinished runs as interrupted". Resolves KI-55.
**Alternatives:** Moving runs to the pg-boss worker (the worker would need the provider SDKs, the vault and the master key, and the end-to-end tests run without a worker); pg-boss consumers inside the API (job expiry would delay resumption past the run's 10-minute limit).
**Consequences:** A call in flight during a crash is made again; a cancel reaches another instance's run before its next call; at most two resumed runs per instance (KI-81).

## ADR-050 · Chat looks facts up in the model catalogue (2026-12-12, accepted by the founder)
**Context:** The chat answered from the model's own training and was told to send people to the Model Explorer for prices, so it could not give real numbers and felt like any general chatbot.
**Decision:** The chat offers the model three tools: `search_models` and `get_model` (the Model Explorer's own queries) and `estimate_cost` (exact decimal arithmetic on catalogue prices, refused when a price is disputed or unknown). Every fact sent back carries its status and each source with the date it last confirmed it, and the system prompt allows only facts the tools returned, said with their source and date. The model may look things up in at most two rounds (three lookups each) before it must answer. The spend guard reserves the whole reply's worst case before streaming (every round resends the conversation, the tool definitions and earlier results, each result capped at 12 KB) and settles the summed usage. Tool calls are provider-neutral in `packages/providers` (`ToolSpec`, `ToolCall`, `ToolResult`, an opaque `replay` for what a provider needs sent back); only the Gemini adapter implements them. The catalogue has no quality scores, so the chat must not rank models by quality and suggests ProofLab instead.
**Alternatives:** Pasting a catalogue extract into every prompt (large, mostly irrelevant, and stale within a conversation); retrieval with embeddings (the catalogue is structured, so filters answer better than similarity).
**Consequences:** A reply that looks things up costs up to three model calls, and its reservation is larger: with the default model (USD 0.30 / 2.50 per 1M tokens) up to about USD 0.10 for a long conversation, against about USD 0.02 before. Replies settle at what they really cost (usually well under a cent), but while one is streaming its reservation counts against the person's USD 0.50 daily limit. Live behaviour with Gemini is unverified (KI-84); lookups are not stored with the message (KI-85).

## ADR-051 · Coding tools use Omniop through MCP with personal access keys (2026-12-12, requested by the co-founder)
**Context:** The founder chose developers as the first paying users. Developers already work in Claude Code, Cursor and Codex, which build software but don't know today's model prices or work out costs exactly. Omniop should be where they are, not another site to visit.
**Decision:** The API serves Omniop as a Model Context Protocol server at `POST /v1/mcp` (reached through the web app's `/api` proxy). It is stateless Streamable HTTP with JSON responses, built on the official `@modelcontextprotocol/sdk`, and offers the chat's three read-only catalogue tools (`search_models`, `get_model`, `estimate_cost`). The tools are reused from ADR-050, so their validation, sourced facts, exact maths and 12 KB limit are the same. Callers authenticate with a personal access key (`omk_` plus 32 random bytes), made and revoked on the account page. Only its SHA-256 hash is stored, and the key is shown once. A person may have at most 10 keys. A key stops working when it is revoked or its owner is suspended, and keys are deleted with the account and listed (names and dates only) in the data export. Requests are rate-limited per key. No AI is called, so the spend cap is untouched.
**Alternatives:** OAuth for MCP (the standard's preferred sign-in, but much more to build and run, and worth it once tools other than developer CLIs connect); a local stdio package (needs publishing to npm and still needs a key); keeping the catalogue web-only.
**Consequences:** Developers can ask their coding tool for live, sourced prices and exact costs, at no AI cost to Omniop. A key in a tool's config is a bearer secret on the developer's machine; revoking it on the account page ends access immediately. Read-only catalogue tools only, for now; project and architecture tools are possible later behind the same keys. Sorting by cheapest surfaces free reseller listings first (KI-86).

## ADR-052 · "Direct from the model maker" is a stated rule over models.dev's maker ids (2026-12-12, requested by the co-founder)
**Context:** Sorting by price put small resellers first, ahead of the companies that make the models (KI-86). Developers usually want the maker's own service.
**Decision:** models.dev's `canonical_model_id` ("maker/model") is imported as a sourced fact, `maker`, kept with its source and date like every other value. A listing counts as direct from the maker when either:
- its seller is named as a maker somewhere in the catalogue, and the listing names that seller as its maker or names no maker (unless its model id starts with another maker's id, such as a host listing "google/…"); or
- the listing's maker runs the seller under its own name, as a regional or subscription platform (`amazon-bedrock`, `google-vertex`, `alibaba-cn`).

Search, the chat and the coding tools offer `directOnly`, and the Model Explorer has a matching box. The model page shows "Made by" where the source names a maker. LiteLLM names only the seller, so it adds nothing here.
**Alternatives:** A hand-written list of model makers. Rejected: it would go stale, and it is not sourced (no fake functionality).
**Consequences:** On the live catalogue, Google (58/58), OpenAI (105/105), Anthropic (20/20), DeepSeek and xAI keep every listing; OpenRouter (0/353) and Google Vertex's resold Claude (0/13) are left out; Amazon Bedrock keeps Amazon's own Nova (20/174). Microsoft's Phi on Azure is missed, because Azure's id is not Microsoft's (KI-87). The rule is only as good as models.dev's maker ids.

## ADR-053 · Projects are planned in the chat (2026-12-12, requested by the co-founder)
**Context:** Describing an idea led to a project page with a form of questions. The co-founder found this not interactive enough; people expect to talk it through, as with any AI assistant.
**Decision:** Describing an idea on the home page still makes a project (one guarded extraction call), but opens the project's own conversation instead of its page. The first message says what Omniop understood and asks the first one or two open questions, built from the brief with no extra model call. In a conversation that belongs to a project, the chat gets extra instructions to interview one or two questions at a time, the project's facts and open questions (marked as data, not instructions), and one more tool, `update_project`. That tool records answers with the same rules as the form (`applyAnswers`, saved as a new `answered` brief version). On request (`designOptions`) it uses the stated defaults for open questions, confirms the project, and designs options through the same function as the project page (registry facts only, no model call, same daily design quota). The model gets each option's monthly cost and the model and price per part, and a link to the full plan. Tool calls for one project run one at a time. The project page, its form and the Projects page's "New project" box are unchanged, one click away ("Open the full plan").
**Alternatives:** A chat widget on the project page (still a form first); letting the model write the brief freely (loses the form's validation and the record of where each fact came from).
**Consequences:** Planning reads as a conversation, but needs a real AI to understand answers; with the development stand-in the chat only echoes, so the form remains the way to finish a plan without a key. The model can mistype an answer; the tool refuses it, saves nothing and asks the model to ask again.

