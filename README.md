# Omniop AI

**The intelligence behind your AI stack.**

Describe what you want to build. Omniop works out which parts need AI (and which don't), recommends models, APIs, libraries and infrastructure for each part, compares real alternatives, forecasts what it will cost to build and run at 100 to 100,000 users, and shows the evidence behind every recommendation. When the market changes (a price drops, a model retires) Omniop re-checks your saved architecture and tells you what it means in money and effort.

> **Status:** private beta in development. See [`PROJECT_STATE.md`](PROJECT_STATE.md).

## Principles
- **Evidence over opinion.** Every price and capability has a source and a date; disagreements between sources are shown, not hidden.
- **Calculated, not guessed.** Costs come from deterministic, tested calculations with visible assumptions and ranges.
- **Plain language first.** Anyone can describe an idea and understand the answer; technical depth is one click away.
- **Neutral.** No paid placement, no affiliate bias.
- **Provider independent.** No single AI vendor underneath.

## Repository
| Path | Purpose |
|---|---|
| `apps/web` | Next.js web application |
| `apps/api` | Fastify API (modular monolith) |
| `apps/worker` | Background jobs: ingestion, verification, re-evaluation, exports |
| `packages/*` | Shared configuration, contracts, database, providers and pure engines |
| `docs/` | Design specs, plans, decisions, product research, security, operations |

Key documents: [Design](docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md) · [Architecture](ARCHITECTURE.md) · [Decisions](DECISIONS.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) · [Test status](TEST_STATUS.md) · [Known issues](KNOWN_ISSUES.md) · [Deployment guide](DEPLOYMENT_GUIDE.md) · [Discovery research](docs/product/discovery-2026-12-02.md)

## Development
Setup instructions live in [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md#local-development).

---
Proprietary. All rights reserved by the project owner.
