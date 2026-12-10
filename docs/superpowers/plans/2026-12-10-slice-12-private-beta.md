# Slice 12: Commercial Private Beta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Make Omniop safe and operable for a small invited beta: security hardening, admin tools, onboarding and feedback, quotas with plan entitlements (billing switched off), observability, and everything needed to stand up staging, with an itemized, sourced cost estimate for the founder to approve. Nothing is bought or deployed in this slice.

**Spec:** spec §12, ADR-034; CLAUDE.md (ask before paid services, public deployment, payments).

## Global Constraints
- **No paid service, deployment or payment activation.** Billing exists only as plans and entitlements; `BILLING_ENABLED` does not exist yet and nothing charges anyone.
- **Every cost in the staging plan carries its source and retrieval date**, or says it could not be confirmed.
- **Security changes are test-first** and listed in the threat model with the test that proves them.
- **Privacy:** feedback is personal data: in the export, deleted with the account, never in logs.

## Review Focus
1. A suspended person cannot sign in or use an existing session → T1 test.
2. "Sign out everywhere" ends every other session → T1 test.
3. Non-admins cannot reach any admin route → T1 test.
4. Quotas refuse plainly and never lose work → T4 tests.
5. The web app sends strict security headers without breaking any page → T1 e2e.

---

### Task 1: Security hardening
**Files:** `apps/web/next.config.ts` (headers); `apps/api/src/modules/me` (sessions); `apps/api/src/modules/admin` (suspend); auth hook; `apps/api/src/security.integration.test.ts`; account page button.
- [ ] Failing tests: web headers (CSP, frame-ancestors, nosniff, referrer, permissions); sign out everywhere; suspended person refused at sign-in and on existing sessions; every `/v1/admin/*` route refuses non-admins; cross-origin mutations refused; oversized bodies refused.
- [ ] Implement; commit `feat(security): headers, sign out everywhere, suspension`.

### Task 2: Admin tools
**Files:** `apps/api/src/modules/admin/{users,system}.ts`; `apps/web/app/admin/*`.
- [ ] Failing tests: people list with joined date, last active, projects, AI spend this month, suspended; system status (database, latest registry runs, last Stack Watch check, running ProofLab runs, month's AI spend, open feedback, request metrics).
- [ ] Implement; commit `feat(admin): people, system status`.

### Task 3: Onboarding and feedback
**Files:** `feedback` table; `/v1/feedback`; admin inbox; "Send feedback" dialog; first-run guide on `/projects`; export.
- [ ] Failing tests: feedback saved with page and kept out of logs; admin inbox and mark handled; export and deletion; guide shown with no projects.
- [ ] Implement; commit `feat: onboarding guide and feedback`.

### Task 4: Plans, quotas and AI routing
**Files:** `packages/contracts/src/plans.ts`; `workspaces.plan` (migration); `apps/api/src/modules/plans/entitlements.ts`; checks in projects, blueprint, ProofLab and handoff routes; `AI_EXTRACTION_MODEL`.
- [ ] Failing tests: each quota refuses with `quota_reached` and a plain message; counts reset daily (UTC); admin sees each workspace's plan; extraction uses its own model when set.
- [ ] Implement; commit `feat: beta plan entitlements and quotas`.

### Task 5: Observability and staging preparation
**Files:** request metrics plugin; `Dockerfile`s for API, worker and web; `scripts/smoke.sh`; `docs/operations/staging-plan.md` (sourced costs, approval checklist, runbook); CI builds the images.
- [ ] Failing tests: metrics count requests and errors by route without paths or bodies; smoke script checks health, readiness and the web app.
- [ ] Implement; commit `feat(ops): metrics, containers and staging plan`.

### Task 6: Documents, merge
- [ ] ADR; THREAT_MODEL; KNOWN_ISSUES; DEPLOYMENT_GUIDE; PROJECT_STATE; TEST_STATUS; CI; merge.
