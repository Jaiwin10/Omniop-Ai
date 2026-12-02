# Test status

Actual results only. A feature is complete when its acceptance checks pass and are recorded here with the date and command used.

## Slice 1 · Brand & design system (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 123 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `next typegen`) |
| Unit and component tests | `pnpm test` | **104/104 pass** (21 files): mark geometry, SVG, ICO, lockup drift, contrast and token parity, theme and toolbar colour, storage, entrance modes and budget, caret flight (including interruption), draft, theme toggle, FocusMark/FocusLockup, composer |
| Integration tests | `pnpm test:integration` | **7/7 pass** (3 files), unchanged by this slice |
| End-to-end | `pnpm test:e2e` | **29/29 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 15) |
| Production builds | `pnpm build` | Pass: API 13.9 KB, worker 5.9 KB, web with `/` static and `/status` dynamic |
| Dependency audit | `pnpm audit --prod --audit-level high` | No known vulnerabilities |
| Asset generation | `pnpm --filter @omniop/brand generate` | Reproducible: re-running leaves every committed asset byte-identical |
| CI (GitHub Actions) | workflow `ci`, run 46825478972 on `720d732` | **Success**: both jobs (lint, typecheck, tests, builds, e2e; dependency audit) |

### Accessibility and layout (automated, in the e2e suite)
- axe-core 4.14 (WCAG 2.0/2.1/2.2 A and AA plus best practice): **no serious or critical violations** on `/` and `/status`, in both themes.
- No console errors, failed requests or 4xx/5xx responses on load; Host Grotesk and Fragment Mono load, in both themes.
- No sideways scrolling at 390×844, 768×1024 and 1440×900, even with a very long unbroken prompt.
- Every control at least 44×44px on phone and tablet sizes (touch emulation).
- No stray scrollbar at 768×1024 and 1440×900; the prompt and its examples stay above the fold on 1366×657 and 1440×789 laptop windows.
- Contrast is enforced by unit tests: every text colour at least 4.5:1 on background and surface, focus ring and control borders at least 3:1, in both themes. The measured table is in `docs/brand/README.md`.
- Keyboard: skip link reaches the main content; arrow keys move between the two modes (native radios); Enter submits, Shift+Enter adds a line.

### Motion
- First visit plays the full entrance, a reload plays the brief one; with reduced motion nothing moves (only the focus border's colour fades) and everything is visible immediately.
- Every entrance animation ends within 1.6 s (read from each animation's delay plus duration); the caret flight is budgeted by a unit test.
- With a mouse, the mint point flies into the prompt, which ends focused with no leftover flight element; touch screens never autofocus.

### Visual review (MotionSites rubric)
Screenshots at phone 390×844, tablet 768×1024 and desktop 1440×900 in both themes, plus laptop windows (1366×657, 1440×789), an early frame (0.35 s) and an entrance contact sheet, all reviewed by eye.
- **Round 1:** average 7.6. Composition 6: on a 1366×768 laptop the prompt sat below the fold. Polish 7: in dark, the selected mode looked pressed in.
- **Fixes:** "Private beta" moved to the header; tighter rhythm on short windows; display size also follows window height; new tested `selected` colour; header home link enlarged to a 44px tap target; entrance retimed into its 1.6 s budget; placeholder contrast raised to AA; header now draws the generated brand lockup.
- **Round 2:** average about 8 with no score under 7 (signature 7, all others 8; media not applicable). No blocking issues.

### Review
Author self-review of the whole branch (no independent reviewer was used). It found and fixed three issues, each now covered by a test: the caret flight could take focus from someone interacting during its 520 ms; light-theme visitors saw the wrong theme icon until the app loaded; the browser toolbar colour followed the system theme instead of the app's. Open items are in `KNOWN_ISSUES.md` (KI-16 to KI-20).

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
