# Test status

Actual results only. A feature is complete when its acceptance checks pass and are recorded here with the date and command used.

## Slice 3 · Registry & ingestion (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 239 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including the new `@omniop/registry`) |
| Unit and component tests | `pnpm test` | **212/212 pass** (44 files) |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **54/54 pass** (12 files) on PostgreSQL 16 + pgvector locally |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **46/46 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 28, auth 2, journey 1, registry 1) |
| Production builds | `pnpm build` | Pass: API 79.8 KB, worker 47.8 KB (registry bundled), web with `/admin/registry` |
| Built worker | `node apps/worker/dist/index.js`, then SIGTERM | Starts with queues `system.heartbeat` and `registry.ingest`; stops cleanly |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `fb08dad`, `76994e5`, `974287f` and the final commit `2b6199d` (run 46955349498, both jobs); the run for `7b404ef` was superseded by the next push |

### Live ingestion (real data, 2026-12-02, `pnpm registry:ingest` against `omniop_dev`)
| Source | Offerings | Values stored | Skipped (malformed) | Ignored (unmapped provider) | Time |
|---|---|---|---|---|---|
| models.dev `api.json` | 9,813 | 47,983 | 0 | 0 | 4.1 s |
| LiteLLM `model_prices_and_context_window.json` | 1,259 | 4,636 | 3 | 5,976 | 0.5 s |
- Two later live runs the same evening inserted **0** values and confirmed all 47,983 + 4,636 (2.1–2.4 s and 0.4 s): the sources had not changed, and nothing was duplicated.
- Open disputes after the run: input price 11, output price 11, cached-input price 13, most output tokens 130, most input tokens 7 (KI-31). The first live run had shown 55 false context-window disputes (input limit compared with total context); fixed by the separate `max_input_tokens` field before these numbers were taken.

### What the tests prove
- **Exact prices:** per-token prices convert by decimal shifting (`3e-7` → `0.3`, never `0.30000000000000004`); bad numbers are rejected, not rounded.
- **Untrusted sources:** wrong types, missing fields and unsafe keys are skipped and counted; a non-object document, an HTML page, a body over 25 MB and a 30 s timeout each fail the run with a named reason while earlier data stays untouched; one failing source does not stop the others.
- **History:** an unchanged value only moves its last-confirmed date; a price that changes and changes back keeps all three observations; a dropped model keeps its values and goes stale after 7 days; nothing is deleted.
- **Disputes:** sources differing by more than 0.5 % open exactly one dispute per offering and field, which closes when they agree again; an admin-verified value wins until a source changes after it, which reopens review.
- **API and page:** search needs a signed-in person, admin routes refuse everyone else (401/403), resolving needs an https link and a value that fits the field, and an admin resolves the fixtures' real Gemini 2.5 Pro price disagreement end to end, after which the API reports the value as verified.
- **Web:** `/admin/registry` has no serious or critical axe violations in either theme (also checked with the tables and the open form on screen), no sideways scrolling at 390/768/1440 and 44px controls on touch.

### Review
Whole-branch self-review (no independent reviewer; the founder's instructions do not ask for subagents). Findings fixed during the slice: false context-window disputes (new `max_input_tokens` field), rounding-noise disputes on token counts (same 0.5 % tolerance), a fragile error-name check in the ingestion loop, a screen-reader-only header that made the page scroll sideways on phones, an ambiguous "Resolve" button label, and a decimal keypad offered for text and whole-number fields.

## Slice 2 · Accounts & privacy foundation (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 196 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages) |
| Unit and component tests | `pnpm test` | **167/167 pass** (35 files) |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **41/41 pass** (9 files) on PostgreSQL 16 + pgvector locally |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **43/43 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 26, auth 2, journey 1) |
| Production builds | `pnpm build` | Pass: API 58.2 KB (Better Auth external), worker 12.9 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical. One **moderate** advisory (esbuild dev server, via drizzle-kit), not reachable at runtime: KI-26 |
| CI (GitHub Actions) | workflow `ci` | **Success** on `c699108` (run 46902682577, both jobs): the whole slice except the final review-fix commits. GitHub Actions started **no run** for `d78d23d` and `f2f3d06` (pushed after a session pause; the workflow is active, cause not visible from the session). Both are verified locally with every check above on the final commit; to be confirmed in Actions (KI-27) |

### What the tests prove
- **Invite gate:** an invited person signs in with an emailed code and gets a personal workspace; an uninvited address gets the same answer and no code or account; admins need no invite; expired, revoked and other people's invites let nobody in; an invite that expires between code and sign-in is refused at account creation, which Google/GitHub sign-ups also pass through.
- **Code safety:** three wrong codes burn the code; a fourth code request within a minute is refused; codes are stored hashed and never appear in logs (nor do email addresses).
- **Isolation:** one person can never read or overwrite another's draft, even with the other workspace's id; a schema test makes every table global by design or workspace-scoped.
- **Privacy:** learning from usage is off by default; consent events are recorded only on change; the export holds drafts, consent history and sign-in methods but no token; deletion needs the typed email and a recent sign-in, then leaves no trace of the person in any column of any table (mutation-checked) and leaves others untouched.
- **CSRF and redirects:** cross-site sign-in, privacy and draft requests are refused; after sign-in only same-site paths are followed.
- **Honesty:** without an email transport, sign-in by code says so (503) and the page explains; Google/GitHub buttons appear only when configured; invites say whether the email went out.
- **Web:** sign-in, account, waitlist and admin pages have no serious or critical axe violations in either theme, no sideways scrolling at 390/768/1440, and 44px controls on touch; the full journey (waitlist → invite → sign-in → draft kept across a reload → export → deletion → no further code) passes end to end.

### Review
Whole-branch self-review (no independent reviewer; the founder's instructions do not ask for subagents). It found and fixed two Important issues, each with a test that failed first: (1) a deployment that forgot `NODE_ENV` would have fallen back to the public development auth secret and the readable development mailbox, so development defaults now require `NODE_ENV` to be explicitly `development` or `test`; (2) a signed-in draft edit that could not be saved (offline, expired session) was lost, so it now stays on the device until the workspace is reachable. One minor item is deferred (a non-JSON error body is reported as a network error). Open items are KI-21 to KI-26.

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
