# Omniop AI — Private Beta Design

**Status:** Approved by the founder on 2026-12-02 (product direction, architecture and private-beta strategy), subject to the spending and approval boundaries in §4.
**Inputs:** the founding directive, the discovery report ([docs/product/discovery-2026-12-02.md](../../product/discovery-2026-12-02.md)) and the founder's decisions of 2026-12-02.
**Tagline:** *The intelligence behind your AI stack.*

---

## 1. Intent

People who want to build software with AI face a fragmented, fast-moving market: roughly one new model per day, a 6,000× spread in output prices, frequent retirements, and public data sources that disagree on price for 4.5–7.6% of models. They choose on popularity, marketing or habit, overspend, over-engineer, or build on something that disappears.

Omniop answers one question well: **"I want to build this. What is the smartest way to build it?"**: what needs AI and what does not, which models/APIs/libraries/infrastructure fit each part, what the realistic alternatives are, what it costs to build and to run at each scale, and what will change. Every recommendation is traceable to evidence, every number has a source and a date, and every guess is labelled as a guess.

The product sells **trust**. A non-technical founder must be able to follow it; a senior engineer must be able to audit it.

## 2. Users

| Tier | Who | What they need from v1 |
|---|---|---|
| Primary | Technical founders, small product teams, independent developers, AI application developers | A defensible architecture and a cost forecast at the moment of decision; re-checks when the market moves |
| Secondary | AI consultants, software agencies, startup builders | Client-ready, sourced decision reports produced quickly |
| Always | People with **no technical knowledge** | Describe an idea in plain words and understand the answer without knowing what a token, API or vector database is |

Omniop must not become a developer-only tool. Technical depth is always available but never required.

## 3. Goals, non-goals, anti-goals

**Goals for the private beta**
1. A user can describe an idea in plain language and receive, in minutes, a structured understanding of the project, a component breakdown with "does this need AI?" verdicts, three or four genuinely different architectures, whole-stack monthly costs at 100 / 1K / 10K / 100K users, evidence for each choice, and an exportable decision report.
2. A genuinely functional general-purpose chat assistant that also knows the user's projects.
3. A continuously refreshed, sourced registry of models, prices and lifecycle data, with freshness and disagreements visible.
4. Saved architectures that are re-checked when market data changes (Stack Watch).
5. Instrumentation that lets us measure usefulness, accuracy and cost-estimate error with real users.

**Non-goals (beta)**: activating payments; a public benchmark platform; selling routing/orchestration as a product; enterprise SSO; team management UI; a mobile app; translated UI (chat already works in any language).

**Anti-goals (what would make this a failure even if it "works")**
- Fake functionality, fabricated benchmark data, hardcoded recommendations disguised as intelligence, or arbitrary cost figures.
- Composite "scores" that imply precision the evidence does not support.
- A jargon-first interface that excludes non-technical users.
- An interface built for screenshots rather than for decisions.
- Silent AI spending, silent fallback to more expensive models, or any spend above the configured cap.
- Recommendations biased by commercial relationships (no paid placement, no affiliate bias).

## 4. Constraints and founder decisions (2026-12-02)

| Area | Decision |
|---|---|
| Repository | `github.com/Jaiwin10/omniop-ai`. All work committed and pushed regularly; nothing accumulates unbacked in a temporary environment. |
| Audience | As §2. Plain-language first. |
| Geography | Operating base India; international English-language product from day one. Architect for multiple currencies, regional provider availability, privacy regimes (e.g. India DPDP, EU GDPR) and future localization. Payment, tax and legal configuration modular; **no legal entity or compliance status is assumed.** |
| Hosting | Managed infrastructure (option A): Vercel for the web app, a managed service for API and worker (Render, Railway or Fly evaluated on value), Neon PostgreSQL. Lean, but never at the expense of security, data integrity or architectural quality. **Expected cost must be shown and approved before any paid service is committed.** |
| AI providers | Gemini (already connected) for development and testing. Provider independence is a fundamental architectural decision: Anthropic, OpenAI, Google, OpenRouter and others are added independently through adapters. |
| AI spending | Configurable **hard limit of USD 10 / month** for additional AI API usage, enforced in code. Free tiers and credits first. Economical models for routine tasks; stronger models only where they measurably help. Omniop's own model selection must demonstrate the cost-conscious selection it recommends. |
| Purchases | No subscriptions, paid services, domains, trademarks or external financial commitments without explicit founder approval. |
| Beta | Private, invite-only, with a waitlist. Public launch and monetization must not require a rewrite. |
| Privacy defaults | Conversations kept until the user deletes them · user data never used for model training · learning from real usage strictly opt-in · server logs retained 30 days · uploaded files deleted with their project. Plus: secure provider-key storage, workspace data isolation, account deletion, data export, transparent privacy controls. |
| Brand | Built from scratch: premium, minimal, sophisticated, distinctive, memorable. Dark-first with a complementary light mode. No domain or trademark commitments until formal checks. |
| Autonomy | Ordinary engineering decisions are made without asking. Ask only for credentials, financial approval, irreversible actions, or decisions that genuinely require the founder. |

## 5. Approaches considered

### 5.1 Where Omniop competes
| Option | Assessment | Decision |
|---|---|---|
| Model catalog / leaderboard | Solved by OpenRouter, Artificial Analysis, LMArena, models.dev | Supporting feature (Model Explorer) only |
| Routing / gateway product | Crowded and consolidating (OpenRouter $113M raise; Portkey acquired; labs adding routing natively) | Internal orchestration only |
| Evaluation platform | Crowded and consolidating (Promptfoo→OpenAI, Langfuse→ClickHouse, Braintrust) | Internal evaluation of Omniop's own recommendations only |
| **Project-level architecture intelligence + whole-stack cost + evidence + Stack Watch** | No tool found that models a whole architecture's cost end-to-end with provenance and re-evaluation | **Chosen wedge** |

### 5.2 System shape
| Option | Trade-off | Decision |
|---|---|---|
| Microservices | Premature operational cost | Rejected |
| Next.js only (route handlers) | Fastest start; weak domain boundary; hard to share engines with workers and future public API/MCP | Rejected |
| **Modular monolith API + separate worker + Next.js web** | Clear boundaries, shared pure engines, one deployable per role | **Chosen** |

### 5.3 How recommendations are produced
| Option | Trade-off | Decision |
|---|---|---|
| Single LLM prompt ("name the best stack") | Cheap to build; unverifiable, hallucination-prone; what competitors do | Rejected |
| Pure rules engine | Deterministic; brittle with natural-language input | Rejected |
| **Hybrid: LLMs interpret and explain; deterministic code filters, scores, calculates and validates against a sourced registry** | More engineering; auditable, reproducible, testable | **Chosen** |

### 5.4 Market data
| Option | Trade-off | Decision |
|---|---|---|
| Scrape everything | Fragile; terms-of-service risk | Rejected |
| Trust one aggregator | Single point of failure; licensing risk; disagreements hidden | Rejected |
| **Observation-based registry across official sources and openly licensed aggregators, with precedence, freshness and dispute tracking** | More modelling up front; correct by construction | **Chosen** |

## 6. Product experience

### 6.1 Principles
1. **Plain language first, depth on demand.** Every recommendation has three layers: a one-sentence verdict; a plain-language "why" with money per month and per user; and collapsed technical details (model IDs, tokens, APIs, sources). An audience preference ("Explain simply" / "Show technical detail") is stored per user. Technical terms carry inline explanations.
2. **Money, not tokens.** Costs appear in the user's display currency per month and per user; token arithmetic lives in the technical layer.
3. **Facts are dated, guesses are labelled.** Every figure shows its source and "last verified" date; assumptions are visually distinct from confirmed facts; stale or disputed data is flagged, never hidden.
4. **Ask little, ask well.** At most about five follow-up questions per analysis, chosen by how much the answer would change the architecture; each skippable with a stated default.
5. **Motion with restraint.** One signature motion per screen; full entrance once per new visitor, under 400 ms on return; reduced-motion respected; nothing is ever stuck invisible if animation fails.

### 6.2 Main surfaces
- **Entry & welcome:** the Omniop identity and one central prompt: *"Describe what you want to build."* Entry points: general chat, start a project analysis, suggested prompts, explore models, resume recent work. Refresh never loses conversations or unsaved input.
- **Chat:** streaming; history; search; edit, regenerate, stop, retry, copy; feedback; Markdown, code and tables; project context; model choice through Omniop's routing or the user's own key; text/PDF attachments first.
- **Stack Architect:** describe → "Here's what I understood" (editable; assumptions separate) → up to ~5 skippable questions → components with "Do I even need AI?" verdicts → 3–4 distinct architectures → per-component choices with evidence, freshness and compatibility flags → costs (running, infrastructure, hidden, development range) at 100/1K/10K/100K users → **margin view** (planned price vs. cost per user) → diagram, decision matrix, roadmap → export (PDF, Markdown, JSON, coding-agent brief) and the shareable **Stack Decision Receipt**.
- **Everyday tools:** Make it smaller · Cheapest working combination · What do I lose with the cheaper model (evidence-labelled) · Hidden cost detector · Expiration warnings.
- **Stack Watch:** saved architectures re-checked when registry data changes; impact shown in money and migration effort.
- **Model Explorer:** search, filter, compare; missing and stale data visible; no invented rankings.
- **Account & privacy:** sign-in (email; Google/GitHub), personal workspace, bring-your-own-key, usage and spend visibility, privacy controls, data export, account deletion.
- **Admin:** registry verification queue, disputes, ingestion runs, AI spend, waitlist and invites, quality metrics.

## 7. System design

### 7.1 Components
```
Browser ──► apps/web (Next.js 16, React 19): UI, SSR, streaming; same-site proxy to the API
              ▼
            apps/api (Fastify 5): modular monolith
              modules: auth · chat · projects · architect · registry · cost · explorer
                       usage/budgets · privacy · admin · waitlist
              ├─► packages/providers: one adapter per provider (official SDKs) + OpenAI-compatible
              ├─► PostgreSQL (Neon in production) + pgvector + full-text search
              └─► job queue (pg-boss on Postgres) ◄── apps/worker: ingestion · verification
                                                     · Stack Watch re-evaluation · exports
```
Pure engines live in packages (`cost-engine`, `recommendation-engine`, `registry`), shared by API and worker, unit-tested without I/O.

### 7.2 Provider layer and spend guard
- One `ModelProvider` interface (generate, stream, count tokens, capabilities, health). Adapters use each provider's **official SDK**; provider-specific behaviour (reasoning effort, caching, refusals, usage fields) stays inside the adapter.
- Every call passes through a **spend guard**: pre-flight worst-case cost check (input estimate + max output at current registry prices) against the remaining monthly budget; post-call recording of actual usage in an `ai_spend_ledger`. Hard monthly cap (default USD 10), per-user daily quotas, per-workflow call limits, kill switch. When the cap is reached, calls are refused with a clear message, never silently degraded or rerouted to a pricier model.
- Omniop's own task→model policy (extraction, classification, synthesis, chat) is derived from the registry and the recommendation engine's scoring: Omniop uses its own intelligence to choose its own models.

### 7.3 Registry and evidence model
- Every external fact is an **observation**: source, snapshot, entity, field, value, context (tier, mode, region, unit, effective dates), retrieval time.
- Resolved records (`providers`, `models`, **`model_offerings`** (a model as served by a specific provider/host: the same open-weight model has different prices on different hosts), `prices`, `capabilities`, `lifecycle`) are derived by source precedence (official > independent > aggregator > community) and freshness. History is never overwritten.
- Disagreements beyond tolerance under the same context create **disputes**; the UI shows them.
- Freshness states: verified, recently checked, stale, outdated, unverified, disputed, deprecated.
- Sources at launch: official provider model lists, models.dev (MIT), LiteLLM price file (MIT), Hugging Face Hub, npm/PyPI/deps.dev, OSV, curated manual entries for APIs and infrastructure plans. OpenRouter data only after a terms review; Artificial Analysis only under a suitable licence; Epoch AI under CC-BY with attribution.
- Ingestion fetchers use per-source domain allowlists, timeouts, retries and private-IP blocking; fetched content is data, never instructions.

### 7.4 Cost engine
- Pure TypeScript library, exact decimal arithmetic, unit normalization.
- Pricing dimensions: input, output, cached input, cache writes (incl. 1-hour), reasoning, audio, image, video, web search, per request, per second/minute, storage, compute-hours, subscriptions, tiers (e.g. prompt-length thresholds), modes (batch, priority, fast), minimums, free quotas.
- Workloads are step graphs (model call, embedding, rerank, search, OCR, storage, hosting…) with frequency and size ranges. Output: low / typical / high plus a seeded P10–P90 simulation; separate ledgers for development, runtime and infrastructure costs; every result references the pricing version used. Development-time estimates are always ranges labelled low-confidence.
- Display currency conversion uses dated FX observations; USD is canonical.

### 7.5 Recommendation engine
1. Structured requirements (schema-validated, repaired on failure, user-confirmed; assumptions separate).
2. Decomposition into components; AI-necessity verdict by rules first, model only for ambiguous cases.
3. Candidate retrieval from the registry; hard-constraint filtering with recorded rejection reasons.
4. Evidence-weighted scoring with versioned, documented priority profiles (cheapest, best quality, fastest, privacy-first, open-weights, easiest, solo developer, production).
5. Architecture assembly that penalizes provider sprawl and keeps single-model designs valid; Pareto selection of 3–4 genuinely different options.
6. Compatibility rules over registry facts; unresolved questions flagged.
7. Explanation generated from the recommendation object; a **grounding validator** rejects any model, price or claim not present in it.

### 7.6 Security and privacy
- Authentication: Better Auth (sessions, email + OAuth, organizations-ready). Registration gated by invite during the private beta.
- Isolation: every query scoped to a workspace in the data layer; cross-workspace tests; row-level security as defence in depth later.
- Provider keys: envelope encryption (AES-256-GCM) with versioned key-encryption keys from the secret manager; never logged; decrypted only in the provider call path; rotation and revocation.
- Untrusted content (uploads, fetched pages, retrieved docs) is always data, never instructions; tool calls validated in code; models never hold secrets or direct database/shell access.
- Logging: structured, redacted, no secrets or message contents; 30-day retention.
- Threat model maintained in `docs/security/`.

### 7.7 International readiness
- USD canonical for provider prices; user display currency (INR, USD, EUR… via dated FX observations).
- Regional availability and data-residency facts in the registry; residency constraints filter candidates; unknowns flagged.
- UI strings through a message catalog from the first screen; locale-aware number, date and currency formatting.
- Payments behind a provider-agnostic interface (candidates later: Stripe, Razorpay, a merchant of record), activated only with approval.

## 8. Quality gates and measurements
- A feature is complete only when its acceptance checks pass and results are recorded in `TEST_STATUS.md` (directive §27).
- Accessibility target WCAG 2.2 AA; responsive at phone/tablet/desktop; dark and light themes; reduced motion.
- Instrumented (privacy-conscious) product events: analysis started/confirmed, option selected, receipt exported/shared, stack saved, Stack Watch alert opened, feedback, and (opt-in) estimate-vs-actual spend.
- Internal evaluation set (~50 labelled project descriptions) for requirement-extraction accuracy and recommendation sanity; grounding-validator failure rate tracked as "unsupported claim rate".

## 9. Delivery: vertical slices
| # | Slice | Done when |
|---|---|---|
| 0 | Foundation | Monorepo, CI, local Postgres, health-checked API/worker/web, state documents and ADRs; all checks green |
| 1 | Brand & design system | Original mark, tokens, app shell, entry and welcome screen; visual and accessibility checks pass |
| 2 | Accounts & privacy foundation | Invite-gated sign-up/login, workspaces, waitlist, export/delete, isolation tests |
| 3 | Registry & ingestion | Observation model, sources, prices with context, freshness, disputes, admin verification; real data ingested |
| 4 | Provider layer, spend guard & chat | Live Gemini chat with streaming and persistence; spend guard enforced and tested |
| 5 | Model Explorer | Search/filter/compare over real registry data |
| 6 | Cost engine & simulator | Golden-tested calculations; simulator and margin view |
| 7 | Project understanding | Extraction, confirmation, follow-up questions |
| 8 | Decomposition & "Do I even need AI?" | Component verdicts with savings |
| 9 | Recommendation engine | Filters, scoring, Pareto options, compatibility, grounded explanation |
| 10 | Architecture outputs | Diagram, matrix, roadmap, exports, Decision Receipt |
| 11 | Saved projects & Stack Watch | Versions, re-evaluation, expiration warnings |
| 12 | BYOK, quotas & internal routing | Encrypted keys, per-user budgets, routing observability |
| 13 | Hardening & staging | Threat-model tests, observability, full E2E suite, staging deployment preparation |

## 10. Left to the builder
Library choices within the chosen stack (component primitives, i18n library, chart rendering, PDF approach), exact schema and index design, scoring weights' initial values (versioned and documented), and UI layout details, all decided during implementation and recorded in `DECISIONS.md` when material.

## 11. Requires founder approval later
Any paid service (with a cost estimate first), AI spend above the cap, domain purchase, trademark filings, payment provider activation, legal entity or tax configuration, public launch, production database changes, and publishing the repository.

## 12. Evolution: AI Architecture Intelligence (founder directive, 2026-12-03)
Same product, brand, stack and data; sharper core job: help technical founders and small AI teams understand, design, validate, financially evaluate and keep optimizing their AI architecture. Five capabilities build on the registry, provider layer, spend guard and chat:
- **Blueprint:** structured project understanding (validated, editable, assumptions separate) → decomposition with "Do I even need AI?" → a **versioned architecture graph** (PostgreSQL tables) → 2–4 materially different options with evidence, confidence, costs and trade-offs → diagram, decision table, roadmap.
- **ProofLab:** BYOK evaluation of candidate models on the user's own small, private task sets under identical conditions; deterministic evaluators first; measured accuracy, schema validity, latency, tokens, retries and **cost per successful result**; strict caps and confirmation.
- **Unit Economics:** deterministic development (range), production and infrastructure costs, cost per user at 100–100K users, margin simulator, scenarios, later calibration against opt-in actuals.
- **Stack Watch:** saved architecture versions; only changes that touch a saved graph alert; impact, cost before/after and migration analysis; the user decides.
- **Build Handoff:** a coding-agent-ready documentation package and Decision Receipt.
Evidence classes throughout: official provider information, independent measurement, third-party benchmark, Omniop's own measurement, estimate, unverified. Explanations are validated against recommendation records; no model price or feature may appear that the registry does not hold. Not built now: a foundation model, a public router, a generic leaderboard, procurement suites, autonomous deployment into user apps, a mobile app, a graph database or microservices. Roadmap: `IMPLEMENTATION_PLAN.md`; decision: ADR-034.

