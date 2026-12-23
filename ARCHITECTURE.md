# Architecture

Living document. The approved design is in [`docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md`](docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md); decisions are logged in [`DECISIONS.md`](DECISIONS.md).

## Shape
A modular monolith API, a background worker and a web app, sharing pure TypeScript engines. PostgreSQL is the single system of record (data, queue, sessions). No microservices; module boundaries are kept clean so modules can be extracted later.

```
Browser ──► apps/web (Next.js 16, React 19)
              │  same-site proxy: /api/* → API (first-party cookies)
              ▼
            apps/api (Fastify 5)  ── modules ──────────────────────────────
              auth · chat · projects · architect · registry · cost · explorer
              usage/budgets · privacy · admin · waitlist
              │
              ├─► packages/providers   one adapter per AI provider (official SDKs)
              │                         + OpenAI-compatible adapter; spend guard
              ├─► PostgreSQL (+ pgvector, full-text search)
              └─► pg-boss queue (in Postgres) ◄── apps/worker
                                                   ingestion · verification
                                                   Stack Watch · exports
```

## Packages (target)
| Package | Responsibility | I/O? |
|---|---|---|
| `packages/config` | Environment schema (Zod), limits, feature flags | reads env |
| `packages/contracts` | Shared request/response schemas and types | none |
| `packages/db` | Drizzle schema, migrations, connection factory | database |
| `packages/observability` | Structured logging with redaction, tracing helpers | none |
| `packages/providers` | `ModelProvider` interface, adapters, spend guard | network |
| `packages/registry` | Observation resolution, precedence, freshness, disputes | none |
| `packages/cost-engine` | Pricing normalization, workload simulation, ledgers | none |
| `packages/chronotwin` | A plan's AI bill under stress: simulated months, limits, growth, traffic, outages (runs in the browser too) | none |
| `packages/archcompiler` | Reads code into facts and holds them against the plan and the catalogue; also built as the downloadable `omniop-check.mjs` | none (its command line reads and, with `--fix`, writes files) |
| `packages/recommendation-engine` | Filtering, scoring, Pareto selection, compatibility, grounding checks | none |
| `packages/ui` | Design tokens and accessible components | none |

Engines marked "none" are pure: deterministic, unit-tested without databases or networks.

## Trust boundaries
1. **Browser ↔ API:** authenticated sessions (httpOnly cookies, same-site), CSRF protection, rate limits, Zod validation on every input.
2. **API ↔ AI providers:** all calls through adapters and the spend guard; provider keys decrypted only in the call path; responses validated before use.
3. **Worker ↔ the internet:** ingestion fetches only allowlisted domains, blocks private IPs, enforces timeouts and size limits; fetched content is stored as data and never executed or treated as instructions.
4. **Workspace isolation:** every data access is scoped by workspace in the data layer, verified by tests.

## Environments
| Environment | Web | API / worker | Database | Status |
|---|---|---|---|---|
| Local | `next dev` | `tsx` watch | PostgreSQL 16 (system) | Slice 0 |
| CI | build only | tests | PostgreSQL 17 + pgvector (service container) | Slice 0 |
| Staging | Vercel | managed container host (TBD, cost approval) | Neon branch | Slice 13 |
| Production | Vercel | managed container host | Neon | After beta validation |

## Versions (pinned at Slice 0, verified 2026-12-02)
Node ≥ 22.12 (CI/production: Node 24 LTS) · pnpm 10.28 · TypeScript 6.0.3 · Next.js 16.4 · React 19.3 · Fastify 5.12 · Zod 4.6 · Drizzle ORM 0.45 · pg-boss 12.40 · Vitest 5.1 · Playwright 1.63 · Biome 2.6.
