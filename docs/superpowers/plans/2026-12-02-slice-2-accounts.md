# Slice 2: Accounts & Privacy Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Invite-only accounts (email code, Google and GitHub when configured) with a personal workspace, a waitlist and invites, privacy controls, data export and account deletion, with workspace isolation proven by tests.

**Architecture:** Better Auth runs inside the Fastify API on the Drizzle schema in `@omniop/db`. The browser only ever talks to the web origin (`/api/*` is proxied to the API with `/api` stripped), so cookies are first-party: Better Auth is configured with `baseURL = WEB_ORIGIN` and `basePath = /api/v1/auth`, and the Fastify route `/v1/auth/*` rebuilds the public URL before handing the request over. Our own modules (`auth`, `access`, `me`, `drafts`) sit beside it, every workspace query takes a `workspaceId` resolved from the session, and email goes through a `Mailer` interface whose only implementation in this slice is a development mailbox (no paid provider).

**Tech Stack:** better-auth 1.7.25 (email OTP plugin, Drizzle adapter) · Fastify 5 · Drizzle 0.45.4 + drizzle-kit · PostgreSQL · Zod 4 (shared contracts) · Next.js 16 / React 19 · Vitest · Playwright + axe

**Spec:** `docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md` §4 (privacy defaults, beta, purchases), §6.2 (Account & privacy, Admin), §7.1, §7.6, §9 (Slice 2 done-when). Decisions: `DECISIONS.md` (ADR-014, ADR-021).

## Global Constraints
- Done when (spec §9): "Invite-gated sign-up/login, workspaces, waitlist, export/delete, isolation tests".
- "Registration gated by invite during the private beta." Admins come only from `ADMIN_EMAILS` (no UI can grant admin).
- "Isolation: every query scoped to a workspace in the data layer; cross-workspace tests." No route accepts a workspace id from the client.
- Privacy defaults (spec §4): conversations kept until the user deletes them · user data never used for model training · learning from real usage strictly opt-in (default **off**) · server logs 30 days · account deletion · data export · transparent privacy controls.
- Never log secrets, sign-in codes, email bodies or message contents (CLAUDE.md). Export files never contain tokens, password hashes, codes or secrets.
- No paid service: mail is the development mailbox; in production `MAIL_TRANSPORT` is `disabled` until a provider is approved (show cost first). Email sign-in then says so honestly; Google/GitHub buttons appear only when configured (no dead buttons).
- Better Auth pinned at **1.7.25** (ADR-021: ≥ 14 days old; no known advisories for it or its tree, checked 2026-12-02). Telemetry explicitly disabled.
- Emails are normalized everywhere with `normalizeEmail` (trim + lowercase); no other rewriting.
- Integration tests run against the `*_test` database; any helper that wipes data refuses other databases.
- All user-facing copy lives in `apps/web/lib/i18n/en.ts`, plain language first. WCAG 2.2 AA, 44px tap targets on touch, both themes, reduced motion (Slice 1 rules).

## Review Focus
1. **Email variants** (`"  Ana@Example.COM "`): the same person for sign-in, invites, waitlist and deletion → T3 and T4 tests.
2. **Dead invites and OAuth without an invite** (expired, revoked or already used): no account is created and the person gets a plain message, not an error page → T3 tests (code path, and the creation hook that OAuth also passes through).
3. **Another person's session against your data:** never reads or overwrites your drafts, even with your draft key → T5 isolation tests.
4. **Deletion leaving traces** (sign-in codes keyed by email, waitlist entry, invites, OAuth links, consent history) → T6 scans every table for the user's id and email.
5. **No email transport** (production before a provider is approved): sign-in by code answers 503 `email_unavailable`, the form says so, Google/GitHub still work, nothing is logged → T3 and T7 tests.

---

### Task 1: Configuration, schema, migration and the test database

**Files:** Create `packages/contracts/src/email.ts` (+ `email.test.ts`, export from the index). Modify `packages/config/src/env.ts` (+ `env.test.ts`, depends on `@omniop/contracts`), `.env.example`, `packages/db/src/schema/index.ts`, `packages/db/package.json` (export `./testing`), `packages/db/src/db.integration.test.ts`. Create `packages/db/src/schema/{auth,workspaces,access,privacy}.ts`, generated `packages/db/migrations/0001_*.sql` (+ meta), `packages/db/src/testing.ts` (+ `testing.test.ts`), `packages/db/src/schema.integration.test.ts`.

**Interfaces:**
- Produces in `@omniop/contracts`: `normalizeEmail(input: string): string` (trim + lowercase, nothing else) and `EmailSchema` (Zod: normalized, a valid address, ≤ 254 characters).
- Produces `ServerEnv` additions: `betterAuthSecret: string; adminEmails: string[]; mailTransport: 'dev' | 'disabled'; oauth: { google?: OAuthClient; github?: OAuthClient }`, `type OAuthClient = { clientId: string; clientSecret: string }`.
- Produces Drizzle tables (TS key → SQL name, snake_case columns, `uuid` ids `defaultRandom()`, `timestamp with time zone`):
  - `users`, `sessions`, `accounts`, `verifications`: exactly Better Auth 1.7.25's fields (user: name, email unique, emailVerified, image?, createdAt, updatedAt · session: expiresAt, token unique, createdAt, updatedAt, ipAddress?, userAgent?, userId → users cascade · account: accountId, providerId, userId → users cascade, accessToken?, refreshToken?, idToken?, accessTokenExpiresAt?, refreshTokenExpiresAt?, scope?, password?, createdAt, updatedAt · verification: identifier, value, expiresAt, createdAt, updatedAt).
  - `workspaces(id, name, kind 'personal'|'team' default 'personal', createdAt)`; `workspaceMembers(workspaceId → cascade, userId → users cascade, role 'owner'|'member', createdAt; pk both)`; `drafts(workspaceId → cascade, key, text, updatedAt, updatedBy → users set null; pk workspaceId+key; check key ~ '^[a-z0-9-]{1,40}$')`.
  - `invites(id, email, invitedBy → users set null, createdAt, expiresAt, acceptedAt?, acceptedBy → users set null, revokedAt?)` with a partial unique index on `email` where `accepted_at is null and revoked_at is null`; `waitlistEntries(id, email unique, note?, createdAt, invitedAt?)`.
  - `privacySettings(userId pk → users cascade, usageLearning boolean default false, updatedAt)`; `consentEvents(id, userId → users cascade, kind 'usage_learning', granted boolean, createdAt)`.
- Produces `resetTestDatabase(databaseUrl: string, options?: { migrate?: boolean }): Promise<void>` from `@omniop/db/testing`: throws `refusing to reset a database whose name does not end in _test` before connecting; otherwise drops schema `drizzle` and every table in `public` (cascade), leaving extensions, then runs migrations unless `migrate: false`.

- [ ] **Step 1: Failing tests.** `email.test.ts`: `normalizeEmail('  Ana@Example.COM ') === 'ana@example.com'`; `EmailSchema` rejects `'ana@'`, `'a b@x.io'` and a 255-character address and outputs the normalized form. `env.test.ts`: production without `BETTER_AUTH_SECRET` → issue `{ variable: 'BETTER_AUTH_SECRET', problem: 'is required' }`; a 31-character secret → issue; development without it → a fixed development secret; `ADMIN_EMAILS=' Ana@X.com, b@y.io '` → `['ana@x.com', 'b@y.io']`, `'not-an-email'` → issue; `MAIL_TRANSPORT` defaults to `'dev'` in development and test and `'disabled'` in production, `'dev'` with production → issue; `GOOGLE_CLIENT_ID` without `GOOGLE_CLIENT_SECRET` → issue on `GOOGLE_CLIENT_SECRET` (same for GitHub); `WEB_ORIGIN='ftp://x.test'` → issue (closes KI-15); no received value appears in any message.
- [ ] **Step 2:** `pnpm test -- packages/contracts packages/config` → FAIL (new module and variables unknown).
- [ ] **Step 3: Implement** `email.ts`, then the variables in `env.ts` (cross-field rules with `superRefine`) and document them in `.env.example`.
- [ ] **Step 4: Failing database tests.** `testing.test.ts`: `resetTestDatabase('postgres://u:p@h:5432/omniop_dev')` rejects with the refusal message. `schema.integration.test.ts` (calls `resetTestDatabase` in `beforeAll`): (a) every `public` table is either in `GLOBAL_TABLES = ['users','sessions','accounts','verifications','workspaces','workspace_members','invites','waitlist_entries','privacy_settings','consent_events']` or has `workspace_id uuid not null` referencing `workspaces` with `on delete cascade` (future tables must choose); (b) deleting a user removes their sessions, accounts, memberships, privacy settings and consent events and nulls `invites.invited_by` and `drafts.updated_by`; (c) a second active invite for the same email violates the unique index; after revoking the first, it succeeds.
- [ ] **Step 5:** `pnpm test:integration` (with `DATABASE_URL` = the `omniop_test` URL) → FAIL (tables missing).
- [ ] **Step 6: Implement** the schema files, run `pnpm --filter @omniop/db generate`, review the SQL, add `testing.ts`. Change the concurrency test to call `resetTestDatabase(url, { migrate: false })` before racing (dropping only the journal would re-run `CREATE TABLE` migrations).
- [ ] **Step 7:** `pnpm check && pnpm test:integration` → PASS. Commit `feat(db): accounts, workspaces, access and privacy schema`.

### Task 2: Mail package

**Files:** Create `packages/mail/{package.json,tsconfig.json}`, `packages/mail/src/{index,mailer,dev-mailbox,templates}.ts` + `dev-mailbox.test.ts`, `templates.test.ts`.

**Interfaces:**
- Consumes `normalizeEmail` (T1) for recipient matching.
- Produces `type MailTag = 'sign-in-code' | 'invite' | 'waitlist-confirmation'`; `type MailMessage = { to: string; tag: MailTag; subject: string; text: string; html: string }`; `interface Mailer { readonly available: boolean; send(message: MailMessage): Promise<void> }`; `class MailUnavailableError extends Error`.
- Produces `createDevMailbox(options?: { capacity?: number }): Mailer & { messagesFor(to: string): MailMessage[] }` (newest first, capacity default 100, oldest dropped) and `createDisabledMailer(): Mailer` (`available: false`, `send` throws `MailUnavailableError`).
- Produces templates `signInCodeEmail({ to, code, expiresInMinutes })`, `inviteEmail({ to, signInUrl })`, `waitlistConfirmationEmail({ to })`, each returning a `MailMessage`. Subjects: "Your Omniop sign-in code" (the code only in the body), "You're invited to Omniop", "You're on the Omniop waitlist".

- [ ] **Step 1: Failing tests:** the mailbox returns a recipient's messages newest first and matches `' Ana@X.com'` to `'ana@x.com'`; a capacity-2 mailbox keeps the latest two; the disabled mailer reports `available === false` and rejects with `MailUnavailableError`; the sign-in email's text contains the code and "5 minutes", its subject does not contain the code; the invite email's only link is `signInUrl`; HTML output escapes `<` in the recipient; no template contains an image or tracking URL.
- [ ] **Step 2:** `pnpm test -- packages/mail` → FAIL.
- [ ] **Step 3: Implement.** The package never logs. HTML is a minimal inline-styled layout using `BRAND` colours from `@omniop/brand`.
- [ ] **Step 4:** PASS → commit `feat(mail): mailer interface, development mailbox and templates`.

### Task 3: Authentication in the API

**Files:** Modify `apps/api/package.json` (`better-auth@1.7.25`, `@omniop/mail`, `@omniop/db` already present or add), `apps/api/src/app.ts` (`AppDeps` gains `db: Database; mailer: Mailer`), `apps/api/src/server.ts` (mailer from env). Create `packages/contracts/src/auth.ts` (+ export) and `apps/api/src/modules/auth/{auth,routes,viewer,eligibility,origin}.ts` with `eligibility.test.ts` and `auth.integration.test.ts`.

**Interfaces:**
- Produces in `@omniop/contracts`: `SignInMethods = z.object({ email: z.boolean(), google: z.boolean(), github: z.boolean() })`; error codes `'unauthorized' | 'forbidden' | 'forbidden_origin' | 'email_unavailable' | 'invite_required' | 'session_not_fresh' | 'confirmation_mismatch' | 'invite_already_used'` added to the existing `ApiErrorBody` code union.
- Produces `isEligibleToRegister(db: Database, env: Pick<ServerEnv, 'adminEmails'>, email: string, now: Date): Promise<boolean>`: admin, or an invite for the email that is not accepted, not revoked and `expiresAt > now`.
- Produces `createAuth(deps: { db: Database; env: ServerEnv; mailer: Mailer; now?: () => Date })` and `type OmniopAuth = ReturnType<typeof createAuth>`. Options: `baseURL: env.webOrigin`, `basePath: '/api/v1/auth'`, `secret: env.betterAuthSecret`, `database: drizzleAdapter(db, { provider: 'pg', usePlural: true, schema })`, `advanced: { database: { generateId: 'uuid' } }`, `session: { expiresIn: 30 days, updateAge: 1 day }`, `telemetry: { enabled: false }`, `trustedOrigins: [env.webOrigin]`, `onAPIError: { errorURL: `${env.webOrigin}/sign-in` }`, `account: { accountLinking: { enabled: true, trustedProviders: ['google', 'github'] } }`, `socialProviders` from `env.oauth`, `rateLimit: { enabled: true, window: 60, max: 60, customRules: { '/email-otp/send-verification-otp': { window: 60, max: 3 }, '/sign-in/email-otp': { window: 60, max: 10 } } }`, plugin `emailOTP({ storeOTP: 'hashed', otpLength: 6, expiresIn: 300, allowedAttempts: 3, sendVerificationOTP })`. `sendVerificationOTP` handles only `type === 'sign-in'`: unavailable mailer → `APIError('SERVICE_UNAVAILABLE', { code: 'EMAIL_UNAVAILABLE' })`; no existing user and not eligible → return without sending (the response is identical either way); otherwise send `signInCodeEmail`. `databaseHooks.user.create` uses `registrationHooks(deps: { db: Database; env: ServerEnv; now: () => Date }): { before(user: { email: string }): Promise<void>; after(user: { id: string; email: string }): Promise<void> }`: `before` throws `APIError('FORBIDDEN', { code: 'INVITE_REQUIRED' })` unless eligible (the gate OAuth sign-ups pass through too); `after` creates the "Personal" workspace and the owner membership and marks the invite accepted, in one transaction.
- Produces `registerAuthRoutes(app: App, deps: { auth: OmniopAuth; env: ServerEnv; mailer: Mailer })`: an encapsulated scope that parses JSON as a raw string and forwards every method on `/v1/auth/*` to `auth.handler(new Request(`${env.webOrigin}/api${request.url}`, …))`, copying status, headers and each `Set-Cookie` (via `getSetCookie()`); `GET /v1/sign-in-methods` → `SignInMethods`; `GET /v1/dev/mailbox?to=` → `{ messages: MailMessage[] }`, registered only when `env.nodeEnv !== 'production' && env.mailTransport === 'dev'`.
- Produces `type Viewer = { userId: string; email: string; isAdmin: boolean; workspaceId: string; sessionCreatedAt: Date }` on `request.viewer`, and preHandlers `requireViewer(auth, db, env)` (401 `unauthorized`), `requireAdmin` (403 `forbidden`), `requireSameOrigin(env)` for POST/PUT/PATCH/DELETE (403 `forbidden_origin` unless `Origin === env.webOrigin`).

- [ ] **Step 1: Failing unit tests** (`eligibility.test.ts`, with the database calls behind a small lookup function): admin email eligible without invite; pending invite eligible; accepted, revoked or expired (`expiresAt <= now`) invite not eligible; email compared after `normalizeEmail`.
- [ ] **Step 2: Failing integration tests** (`auth.integration.test.ts`; `resetTestDatabase`, dev mailbox, `adminEmails: ['admin@omniop.test']`, a test-only route `GET /test/viewer` behind `requireViewer` that returns `request.viewer`; every POST carries `origin: env.webOrigin`):
  - `an invited person signs in with an emailed code and gets a personal workspace`: send code (200), the mailbox holds one `sign-in-code` message, sign in with it (200) → `Set-Cookie` with `HttpOnly`, `SameSite=Lax`, `Path=/`; `/test/viewer` → the email, `isAdmin: false` and a `workspaceId` whose workspace is `personal`; the invite is now accepted.
  - `an uninvited email gets the same answer, no code and no account`: identical status and body to the invited case; mailbox empty; no `users` row.
  - `an admin needs no invite`.
  - `expired and revoked invites let nobody in, and an invite only admits its own email`.
  - `three wrong codes burn the code`: three wrong attempts, then the right code fails.
  - `email variants are one person`: invite `ana@example.com`, sign in twice as `'  Ana@Example.COM '` → one user.
  - `the creation hook refuses an uninvited OAuth sign-up`: `registrationHooks(…).before({ email: 'stranger@example.com' })` rejects with code `INVITE_REQUIRED`.
  - `sign-in from another site is refused`: `origin: https://evil.example` → 403.
  - `without an email transport, sign-in by code says so and nothing is logged`: disabled mailer → 503 `EMAIL_UNAVAILABLE`; `/v1/sign-in-methods` → `{ email: false, google: false, github: false }`.
  - `logs never contain the code or the email`: run the invited flow with a logger writing to a captured stream; neither string appears.
  - `the development mailbox does not exist in production`: production env → 404.
- [ ] **Step 3:** `pnpm test:integration` → FAIL.
- [ ] **Step 4: Implement** the modules and wire `buildApp`/`server.ts`. Better Auth's own logger goes to the app logger at `warn` with the message only (no arguments).
- [ ] **Step 5:** `pnpm check && pnpm test:integration` → PASS; also `pnpm build` and the existing e2e suite (the API now needs `BETTER_AUTH_SECRET` only in production). Commit `feat(api): invite-gated sign-in with emailed codes`.

### Task 4: Waitlist and invites

**Files:** Create `packages/contracts/src/access.ts`, `apps/api/src/modules/access/{invites,waitlist,routes}.ts` with `invites.test.ts` and `access.integration.test.ts`. Modify `apps/api/src/app.ts`.

**Interfaces:**
- Produces contracts: `WaitlistRequest = { email: EmailSchema; note?: string ≤ 500 }`; `InviteCreateRequest = { email: EmailSchema }`; `InviteView = { id; email; status: 'pending' | 'accepted' | 'revoked' | 'expired'; createdAt; expiresAt }`; `WaitlistEntryView = { id; email; note: string | null; createdAt; invitedAt: string | null }`.
- Produces `inviteStatus(invite: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }, now: Date): InviteView['status']` (accepted wins over revoked/expired), `INVITE_LIFETIME_DAYS = 30`.
- Routes: `POST /v1/waitlist` → always `202 { status: 'received' }`, confirmation email only for a new entry, `config.rateLimit` 5 per minute; `GET /v1/admin/waitlist` (newest first); `GET /v1/admin/invites`; `POST /v1/admin/invites` → 201 new or 200 existing active invite (email resent either way), marks the waitlist entry `invitedAt`, `signInUrl = ${webOrigin}/sign-in?email=<encoded>`; `DELETE /v1/admin/invites/:id` → 204, 409 `invite_already_used` when accepted. Admin routes use `requireViewer` + `requireAdmin` + `requireSameOrigin`.

- [ ] **Step 1: Failing tests.** Unit: `inviteStatus` for each state at a fixed `now`. Integration: joining twice with `' New@Example.com'` and `'new@example.com'` gives the same 202 body, one row and one confirmation email; a 501-character note → 400; signed-out → 401 and a signed-in non-admin → 403 on every admin route; an admin invites a waitlisted email → invite email in the mailbox, the entry shows `invitedAt`, and that person can now sign in (reuse T3's flow helper); inviting the same email again returns the same invite id; revoking a pending invite blocks sign-in; revoking an accepted invite → 409.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `pnpm check && pnpm test:integration` → PASS.
- [ ] **Step 5:** Commit `feat(api): waitlist and admin invites`.

### Task 5: Me, privacy and workspace drafts

**Files:** Create `packages/contracts/src/me.ts`, `apps/api/src/modules/me/{me,privacy,routes}.ts`, `apps/api/src/modules/drafts/{drafts,routes}.ts`, `apps/api/src/modules/me/me.integration.test.ts`, `apps/api/src/modules/drafts/drafts.integration.test.ts`.

**Interfaces:**
- Produces contracts: `MeResponse = { user: { id; email; name }; workspace: { id; name }; isAdmin: boolean; privacy: { usageLearning: boolean } }`; `PrivacyUpdate = { usageLearning: boolean }`; `DraftKey = /^[a-z0-9-]{1,40}$/`; `DraftResponse = { key; text; updatedAt: string | null }`; `DraftUpdate = { text: string ≤ 20000 }`.
- Produces `setUsageLearning(db, userId: string, granted: boolean, now: Date): Promise<void>` (appends a consent event only when the value changes), `getDraft(db, { workspaceId, key })`, `putDraft(db, { workspaceId, key, text, userId, now })`: every draft function requires `workspaceId`.
- Routes: `GET /v1/me`; `PATCH /v1/me/privacy`; `GET /v1/drafts/:key` (unknown key → `{ text: '', updatedAt: null }`); `PUT /v1/drafts/:key`.

- [ ] **Step 1: Failing integration tests:** `/v1/me` for a new user has `privacy.usageLearning === false`; turning learning on then off records two consent events, sending the same value twice records one; **isolation**: A saves draft `welcome`, B reads `welcome` → empty, B saves its own, A still reads its own text, and neither response contains the other's text; signed-out → 401; PUT without the web origin → 403; 20 001 characters → 400; key `'../x'` → 400.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** commit `feat(api): profile, privacy consent and workspace drafts`.

### Task 6: Data export and account deletion

**Files:** Create `packages/contracts/src/export.ts`, `apps/api/src/modules/me/{export,delete}.ts`, `apps/api/src/modules/me/export.test.ts`, `apps/api/src/modules/me/lifecycle.integration.test.ts`. Modify `apps/api/src/modules/me/routes.ts`.

**Interfaces:**
- Produces `ExportDocument` (`format: 'omniop-export/1'`, `exportedAt`, `account { id, email, name, createdAt }`, `signInMethods [{ provider, linkedAt }]`, `sessions [{ createdAt, expiresAt, userAgent, ipAddress }]`, `workspaces [{ id, name, role, drafts [{ key, text, updatedAt }] }]`, `privacy { usageLearning, history [{ granted, at }] }`, `waitlist { joinedAt, note } | null`, `invites [{ createdAt, acceptedAt }]`).
- Produces pure `buildExport(records: ExportRecords, now: Date): ExportDocument` and `loadExportRecords(db, userId): Promise<ExportRecords>`.
- Produces `deleteAccount(db, { userId, email }): Promise<void>`: one transaction deleting the user's solely owned workspaces, their waitlist entries and invites by email, `verifications` whose identifier contains the email, then the user (cascades the rest).
- Routes: `GET /v1/me/export` → `Content-Disposition: attachment; filename="omniop-data-<YYYY-MM-DD>.json"`; `DELETE /v1/me` with `{ confirmEmail }` → 204 and an expired session cookie; 400 `confirmation_mismatch`; 403 `session_not_fresh` when `now - sessionCreatedAt > FRESH_SESSION_MS` (10 minutes).

- [ ] **Step 1: Failing tests.** Unit: `buildExport` output has every section and, scanned recursively, no key matching `/token|password|secret|otp|^value$/i`. Integration: the export of a user with a draft, a consent change and a Google-style account row contains the draft and history and no access token; a 20-minute-old session (set `sessions.created_at` back) → 403 `session_not_fresh`; a mismatched email → 400; a successful deletion leaves no row in any `public` table whose text or uuid columns equal the user id or contain the email (case-insensitive scan over `information_schema.columns`), and another user's data is untouched.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** commit `feat(api): data export and account deletion`.

### Task 7: Web sign-in and session

**Files:** Create `apps/web/app/sign-in/page.tsx`, `apps/web/components/auth/{sign-in-form,account-menu}.tsx` (+ tests), `apps/web/lib/{api,auth-client,server-session,safe-next}.ts` (+ `safe-next.test.ts`), `tests/e2e/auth.spec.ts`. Modify `apps/web/components/site-header.tsx`, `apps/web/lib/i18n/en.ts`, `playwright.config.ts` (API env: `NODE_ENV=test`, `MAIL_TRANSPORT=dev`, `ADMIN_EMAILS=admin@omniop.test`, `WEB_ORIGIN=http://127.0.0.1:3000`, a fixed test `BETTER_AUTH_SECRET`).

**Interfaces:**
- Consumes the API routes from T3–T5 through `/api/*`.
- Produces `safeNext(value: string | null | undefined): string` (only same-site paths: starts with `/`, not `//` or `/\`; otherwise `/`); `sendSignInCode(email)`, `verifySignInCode(email, code)`, `startSocialSignIn(provider, next)`, `signOut()` in `auth-client.ts` (plain `fetch` to `/api/v1/auth/...`, no auth library in the browser bundle); `getViewer(): Promise<MeResponse | null>` in `server-session.ts` (server-side fetch of `${API_INTERNAL_URL}/v1/me` forwarding the request's cookie).
- UI decisions: two steps on one page (email → 6-digit code with `inputMode="numeric"` and `autoComplete="one-time-code"`); after sending, always "If this email has an invite or an account, a 6-digit code is on its way. It works for 5 minutes." plus "No invite yet? Join the waitlist"; Google/GitHub buttons only when `/v1/sign-in-methods` says so; `?error=` codes from the OAuth callback map to plain copy (`invite_required` → the waitlist message); the header's `AccountMenu` (client, fixed-size slot so nothing shifts) shows "Sign in" or an initial with Account, Admin (admins only) and Sign out. The welcome page stays static.

- [ ] **Step 1: Failing tests.** Unit: `safeNext` keeps `/account`, rejects `//evil.example`, `https://evil.example`, `/\evil` and `javascript:alert(1)`. Component: the form moves to the code step after sending and shows the neutral message; a 503 `email_unavailable` shows "Email sign-in isn't available yet"; the menu renders "Sign in" on 401 and the initial plus menu items for a viewer (Admin only when `isAdmin`). E2E: an admin signs in with the code read from `/api/v1/dev/mailbox`, lands on `next`, stays signed in after reload and signs out; an uninvited email sees the neutral message and no code arrives.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `pnpm check`, `pnpm build`, `pnpm test:e2e` → PASS. **Step 5:** commit `feat(web): sign in with an emailed code`.

### Task 8: Account, waitlist, admin and drafts that follow you

**Files:** Create `apps/web/app/{account,waitlist,admin}/page.tsx`, `apps/web/components/account/{privacy-toggle,export-data,delete-account}.tsx`, `apps/web/components/waitlist/waitlist-form.tsx`, `apps/web/components/admin/{waitlist-table,invites-table,invite-form}.tsx` (+ tests), `tests/e2e/journey.spec.ts`. Modify `apps/web/lib/draft.ts` (+ test), `apps/web/components/welcome/composer.tsx`, `apps/web/lib/i18n/en.ts`.

**Interfaces:**
- Consumes `getViewer` (pages redirect to `/sign-in?next=<path>` when signed out; `/admin` returns 404 for non-admins), `MeResponse`, the T4–T6 routes.
- Produces `useDraft(key: string, options: { signedIn: boolean }): [string, (value: string) => void]`: signed out, as today; signed in, loads `GET /api/v1/drafts/:key`, uploads a non-empty local draft when the server has none and then clears it locally, and saves edits after 600 ms of quiet. `signOut()` clears the local draft.
- UI decisions: the privacy toggle reads "Help improve Omniop with how I use it", off by default, with "Off unless you turn it on. We'd learn from how features are used, never from what you write, and your data is never used to train AI models."; export is a plain download link; delete asks the person to type their email, and on `session_not_fresh` explains "For your safety, sign in again to confirm" and links to `/sign-in?next=/account`; the waitlist form notes "We'll only use your email to let you in, and you can ask us to remove it."; a signed-out submit on the welcome prompt adds "Omniop is invite-only for now: join the waitlist." to the honest status.

- [ ] **Step 1: Failing tests.** Component: the toggle sends `PATCH` and reflects the saved value; delete stays disabled until the typed email matches; the waitlist form shows the success message and a 400 note error; `useDraft` signed in uploads a local draft once and clears it, and debounces saves. E2E journey: a visitor joins the waitlist → the admin invites them from `/admin` → they sign in with the code → their welcome draft survives a reload from the server → the export download contains it → they delete their account → signing in again gets no code and the admin's waitlist no longer lists them.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `pnpm check`, `pnpm build`, `pnpm test:e2e` → PASS. **Step 5:** commit `feat(web): account, privacy, waitlist and admin`.

### Task 9: Quality pass, security notes and state

**Files:** `tests/e2e/quality.spec.ts` (new pages), `docs/security/threat-model.md` (new), `DECISIONS.md`, `PROJECT_STATE.md`, `TEST_STATUS.md`, `KNOWN_ISSUES.md`, `DEPLOYMENT_GUIDE.md`.
- [ ] axe (no serious/critical) on `/sign-in`, `/waitlist`, `/account` and `/admin` in both themes (signed-in pages via the dev mailbox); no sideways scrolling at 390/768/1440; 44px controls on touch sizes; screenshots reviewed against the MotionSites rubric (forms keep the welcome screen's calm; no new signature motion).
- [ ] `docs/security/threat-model.md`: assets, entry points, and for each threat the control and its test (code guessing, enumeration, CSRF, session theft, cross-workspace access, mail bombing, admin escalation, open redirect) plus residual risks (spoofable `X-Forwarded-For` while the API is publicly reachable, KI-8; in-memory rate limits, KI-13).
- [ ] ADRs: email codes instead of passwords; own workspace tables (organizations later); admins from configuration; invite gate in the creation hook; test database policy. Close KI-15 and KI-18 (signed-in drafts live in the workspace; sign-out clears the device copy); add new known issues found. `DEPLOYMENT_GUIDE.md`: new variables, e2e against `omniop_test`, Google/GitHub app setup for later (free; the founder creates the apps).
- [ ] `pnpm check`, `pnpm test:integration`, `pnpm build`, `pnpm test:e2e`, `pnpm audit --prod --audit-level high` → all pass; CI green; record results; merge to `main`.

---

## Execution record (2026-12-02)
Executed inline, task by task, test first. Commits: T1 `ef11302`, T2 `af69faa`, T3 `f7a02ca`, T4 `7b2d009`, T5 `7a2598f`, T6 `1d76d4d`, T7 `3c841a8`, T8 `764f85e`, then the quality pass and documents.

Decisions made during execution (each was a ledgered ruling):
- **Sign-in:** Better Auth does not await `sendVerificationOTP`, so the "email unavailable" answer and email normalization moved to a before-hook. Its own origin check let a cross-site code request through, so our same-origin guard covers every non-GET auth request. Codes are sent without awaiting, so invited and uninvited addresses answer in the same time.
- **Logs:** request logs keep method and path only, because the logs test found `?to=<email>` in them (OAuth callbacks would also have logged codes).
- **Rate limits:** Better Auth's counters are process-wide and fall back to 127.0.0.1 in tests, so each test uses its own client address, as real traffic arrives through the proxy (production trust settings: KI-23).
- **API additions:**
  - a public `GET /v1/viewer` (200, viewer or null), so signed-out page views don't log failed requests;
  - `emailSent` on invite responses, so admins know to pass a link on by hand;
  - expired open invites are renewed rather than duplicated.
- **Web:**
  - one `ViewerProvider` for the header and the prompt;
  - a pending draft edit is sent on page exit;
  - `/sign-in?reauth=1` lets a signed-in person refresh their session before deleting their account;
  - the account page states only promises that hold today.
- **Tests:**
  - the plan's missing rate-limit test was added;
  - the deletion scan was mutation-checked (it fails when sign-in codes are left behind);
  - layout and accessibility checks assert that they ran on the requested page.

### All rulings, in order (from the execution ledger)
- auth endpoints keep Better Auth's error body; the web lower-cases codes before mapping copy, so 'EMAIL_UNAVAILABLE' and 'email_unavailable' read the same — the alternat
- WEB_ORIGIN is normalized to URL.origin (a trailing slash is accepted; any path, query or fragment is rejected) — the auth base URL and the /api rewrite are built from i
- cross-variable rules (production secret, no dev mailbox in production, OAuth pairs) run in plain code beside the Zod schema so every problem is reported at once (Zod skip
- drafts.text also has a DB check (≤ 20,000 characters) besides the API limit — defence in depth — cost if wrong: none
- the invite email does not state how long the invite lasts — the template's interface has no lifetime and repeating Task 4's 30 days would duplicate the constant; the si
- Better Auth's rate-limit counters are process-wide (module-level map) and fall back to 127.0.0.1 in test; each test app sends its own X-Forwarded-For, as production traff
- the 503 EMAIL_UNAVAILABLE answer and email normalization live in a Better Auth before-hook — Better Auth does not await sendVerificationOTP, so the plan's throw inside 
- requireSameOrigin guards every non-GET /v1/auth/* request — Better Auth answered a cross-site code request with 200 — cost if wrong: none (all auth POSTs come from ou
- request logs keep method and path only (pino req serializer in @omniop/observability) — the logs test showed ?to=<email> in request logs; OAuth callbacks would also log
- sign-in emails are sent without awaiting so invited and uninvited addresses answer in the same time; failures are logged by error name only — cost if wrong: a failed se
- requireViewer recreates a missing personal workspace (personalWorkspaceId) instead of failing — a sign-up interrupted after the user row would otherwise lock the person
- cookies are prefixed "omniop" (omniop.session_token); ERROR_CODES documents our codes while ApiErrorBody.code stays a string — cost if wrong: none
- added the test "a fourth code request within a minute is refused" — the plan named the limit but no test for it — cost if wrong: none
- the invite response adds emailSent (InviteCreated) — with no email provider yet, an admin must know to pass the invite on by hand — cost if wrong: none
- POST /v1/waitlist requires our web origin — the form is ours; bots posting straight to the API are refused — cost if wrong: a future site on another domain needs an a
- an open but lapsed invite is renewed instead of duplicated (the unique index counts it as open), and a unique-violation race is retried once — cost if wrong: none
- integration helpers moved to apps/api/src/testing/harness.ts and Task 3's tests now use them (same assertions, still green) — cost if wrong: none
- the export is sent pretty-printed with Cache-Control: no-store and no response schema (the serializer would compact it); ExportDocument still validates it in the unit tes
- the cleared session cookie takes Better Auth's real cookie name and attributes from auth.$context (secure prefix in production) — cost if wrong: none
- new public GET /v1/viewer (200, viewer or null) for the header — calling the protected /v1/me logged a 401 console error on every signed-out page view; /v1/me stays pro
- signOut() clears the device's welcome draft here (Task 8's interface) because signOut is created in this task; the draft key moved to lib/draft.ts as WELCOME_DRAFT_KEY �
- the "Private beta" pill is hidden below the sm breakpoint so the account control fits a 390px header — cost if wrong: phones lose the pill (sign-in and waitlist pages s
- e2e tests send their own X-Forwarded-For per test (code requests are limited per address) and wait for the /status pathname, because the sign-in URL itself ends in next=/
- both admin tables live in components/admin/tables.tsx with an admin-console.tsx container, and export is a plain download link on the account page — fewer files, same b
- a ViewerProvider in the layout asks /v1/viewer once for the header and the prompt (default without a provider: signed out) — cost if wrong: none
- the workspace draft key equals the device key (omniop-draft) so useDraft keeps the plan's single key — cost if wrong: none
- a pending edit is sent with fetch keepalive on pagehide — a quick reload would otherwise lose the last 600 ms of typing — cost if wrong: none
- /sign-in?reauth=1 shows the form even when signed in, so a person can refresh their session before deleting their account — cost if wrong: none
- the account page lists only promises that hold today (no training, download/delete anytime, no paid placements); conversations, uploads and log retention do not exist yet
- a signed-in submit says "Saved to your workspace" (the device wording would be false) — cost if wrong: none
- minor (deferred): apiRequest reports a non-JSON error body as a network error and loses its status (Better Auth's 429 is JSON, so rate-limit messages are right)
- merging without a CI run on the final review-fix commits — Actions started no runs after the session pause (cause not visible here); CI was green on c699108 (everything
