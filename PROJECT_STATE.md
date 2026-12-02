# Project state

_Last updated: 2026-12-02_

## Where we are
- Discovery complete; product direction, architecture and private-beta strategy **approved by the founder on 2026-12-02**.
- Approved design: [`docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md`](docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md).
- **Current slice: 0 (Foundation)**, in progress on branch `slice/0-foundation`.

## Slice status
| # | Slice | Status |
|---|---|---|
| 0 | Foundation | In progress |
| 1 | Brand & design system | Not started |
| 2 | Accounts & privacy foundation | Not started |
| 3 | Registry & ingestion | Not started |
| 4 | Provider layer, spend guard & chat | Not started |
| 5 | Model Explorer | Not started |
| 6 | Cost engine & simulator | Not started |
| 7 | Project understanding | Not started |
| 8 | Decomposition & "Do I even need AI?" | Not started |
| 9 | Recommendation engine | Not started |
| 10 | Architecture outputs & Decision Receipt | Not started |
| 11 | Saved projects & Stack Watch | Not started |
| 12 | BYOK, quotas & internal routing | Not started |
| 13 | Hardening & staging | Not started |

## Budget and commitments
- AI API spend to date: **USD 0.00** of the USD 10/month cap.
- Paid services: none. Domains/trademarks: none.

## Environment notes
- Development happens in a temporary cloud container; **everything must be committed and pushed**. Git workflow: `main` receives verified slices; work happens on `slice/*` branches pushed after every meaningful step.
- Gemini API is connected in the development environment (proxy-injected key; never stored in the repo).
- Local PostgreSQL 16 + pgvector 0.6 (system packages; Docker daemon unavailable). CI uses PostgreSQL 17 + pgvector.

## How to resume
1. Read `CLAUDE.md`, then this file, then `IMPLEMENTATION_PLAN.md`.
2. Check out the branch for the current slice and run `pnpm install && pnpm check`.
3. Continue from the first unchecked task in the current slice plan under `docs/superpowers/plans/`.
