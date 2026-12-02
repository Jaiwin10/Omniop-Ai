# Implementation plan

Master plan for the private beta. Each slice is a usable vertical increment, planned in detail when it starts (`docs/superpowers/plans/`) and merged to `main` only when its done criteria pass. Order may change when engineering dependencies require it; changes are recorded here.

| # | Slice | Goal | Done when | Detailed plan |
|---|---|---|---|---|
| 0 | Foundation | Monorepo, tooling, CI, local DB, health-checked API/worker/web shells, state docs | Lint, typecheck, unit/integration/e2e tests and builds pass locally and in CI | [Slice 0](docs/superpowers/plans/2026-12-02-slice-0-foundation.md) |
| 1 | Brand & design system | Original mark and wordmark, design tokens (dark/light), typography, motion identity, app shell, entry and welcome screen | Visual tests at phone/tablet/desktop in both themes; accessibility review; reduced motion verified | [Slice 1](docs/superpowers/plans/2026-12-02-slice-1-brand.md) |
| 2 | Accounts & privacy foundation | Better Auth (email + Google/GitHub), invite-gated registration, waitlist, personal workspaces, data export, account deletion, privacy settings | Auth flows E2E; workspace isolation tests; export/delete verified | [Slice 2](docs/superpowers/plans/2026-12-02-slice-2-accounts.md) |
| 3 | Registry & ingestion | Observation model, sources, providers/models/offerings/prices with context, freshness, disputes; connectors for official lists, models.dev, LiteLLM, Hugging Face, deps.dev/npm/PyPI, OSV; admin verification queue | Real data ingested reproducibly; disputes detected; history preserved; parser tests | [Slice 3](docs/superpowers/plans/2026-12-02-slice-3-registry.md) (model catalogs first; library sources follow before Slice 9) |
| 4 | Provider layer, spend guard & chat | `ModelProvider` interface, Gemini adapter, spend guard and ledger, streaming chat with persistence, search, edit/regenerate/stop/retry/copy, feedback | Live Gemini chat verified; spend cap enforced in tests; failure modes tested | — |
| 5 | Model Explorer | Search, filter, compare over registry data with freshness and missing data shown | E2E over real data; no invented rankings | — |
| 6 | Cost engine & simulator | Pricing-unit normalization, workload step graphs, low/typical/high + seeded ranges, three ledgers, FX display, simulator, margin view | Golden tests against hand-verified examples; simulator recalculates live | — |
| 7 | Project understanding | Schema-validated extraction with repair, "Here's what I understood", assumptions, ≤5 skippable questions | Evaluation set baseline recorded; malformed output never reaches engines | — |
| 8 | Decomposition & "Do I even need AI?" | Component breakdown, AI-necessity verdicts with savings | Rule tests + evaluation set results | — |
| 9 | Recommendation engine | Hard filters, evidence-weighted scoring, priority profiles, Pareto options, compatibility, grounded explanation | Engine unit tests; grounding validator blocks unsupported claims | — |
| 10 | Architecture outputs | Diagram, decision matrix, roadmap, exports (PDF/Markdown/JSON/agent brief), Decision Receipt | Export snapshots; receipts contain sources and dates | — |
| 11 | Saved projects & Stack Watch | Versions, re-evaluation on registry change, expiration warnings | Change event → re-evaluation → alert verified end-to-end | — |
| 12 | BYOK, quotas & internal routing | Encrypted provider keys, per-user budgets, routing observability | Key never exposed (tests); budgets enforced | — |
| 13 | Hardening & staging | Threat-model tests, observability, full E2E suite (§23.3), staging deployment preparation, payments in test mode | Full suite green; staging plan with approved costs | — |

**Changes:** Slice 3 (2026-12-02) ingests models.dev and LiteLLM only; the Hugging Face, deps.dev/npm/PyPI and OSV connectors move to a later registry increment, planned before Slice 9 needs them. OpenRouter stays out until KI-1 is resolved.
