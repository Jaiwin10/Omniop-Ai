# Test status

Actual results only. A feature is complete when its acceptance checks pass and are recorded here with the date and command used.

## Slice 0 · Foundation (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 63 files) |
| Typecheck | `pnpm typecheck` | Pass (7 packages, TypeScript 6.0.3) |
| Unit tests | `pnpm test` | **35/35 pass** (7 files) |
| Integration tests | `pnpm test:integration` | **7/7 pass** (3 files) on PostgreSQL 16.15 + pgvector 0.6.0 locally; PostgreSQL 17 + pgvector in CI |
| End-to-end | `pnpm test:e2e` | **1/1 pass**: Chromium against production builds of API and web; no console errors |
| Production builds | `pnpm build` | Pass: API bundle 13.9 KB, worker 5.9 KB, web (Next.js 16.4.6) |
| Dependency audit | `pnpm audit --prod --audit-level high` | No known vulnerabilities |
| CI (GitHub Actions) | workflow `ci`, run 46792656011 on `c340174` | **Success**: both jobs |

### Behaviours verified beyond the automated suite
- **Built API:** `/v1/health` 200; `/v1/health/ready` 200 (database + pgvector); unknown route → 404 in the error contract with a request id; `nosniff` and `x-request-id` headers; SIGTERM → graceful shutdown, exit code 0.
- **Built worker:** logs `worker started`; SIGTERM → `worker stopped`, exit code 0; zero error logs.
- **`pnpm dev`:** web, API and worker start together; web renders `API: ready`; the same-site proxy `/api/v1/health` returns 200.
- **API down:** the web page still returns 200 and renders `API: unreachable`.
- **Concurrent migrations:** without the advisory lock, two simultaneous migrators failed 3/3 (`duplicate key … pg_namespace_nspname_index`); with the lock, 3/3 pass. Pinned by the integration test.

### Review
Whole-branch review was an author self-review (no independent reviewer was used). No Critical or Important findings; five Minor items deferred to the slices that own them (see `KNOWN_ISSUES.md`).
