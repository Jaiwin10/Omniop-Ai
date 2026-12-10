# Staging plan (awaiting founder approval)

Nothing here has been bought or created. Each service below needs the founder's approval of its cost first (CLAUDE.md). Prices were retrieved on **2026-12-10** from each vendor's own pages; vendors change prices, so confirm them on the linked page when signing up.

## Recommended staging setup: about USD 21 a month

| Part | Service and plan | Monthly cost | Source (retrieved 2026-12-10) |
|---|---|---|---|
| Web app (`web` image) | Render web service, Starter (0.5 CPU, 512 MB) | USD 7 | [Render Node.js hosting](https://render.com/hosting/nodejs): "always on from $7/mo"; [Render hosting cost article](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses) |
| API (`api` image) | Render web service, Starter | USD 7 | as above |
| Worker (`worker` image) | Render background worker, Starter | USD 7 (assumed the same instance price as a web service; confirm on [render.com/pricing](https://render.com/pricing)) | as above |
| Database (PostgreSQL with pgvector) | Neon Free (100 CU-hours of compute per project a month, 1 GB storage) | USD 0 | [Neon plans](https://neon.com/docs/introduction/plans) |
| Email (sign-in codes, invites) | Resend Free (3,000 emails a month, 100 a day) | USD 0 | [Resend pricing](https://resend.com/pricing) |
| AI | Omniop's own hard cap, unchanged | up to USD 10 | `AI_MONTHLY_HARD_LIMIT_USD` |
| **Total** | | **about USD 21 + AI up to USD 10** | |

Not included and not yet priced: a domain name (price depends on the name and registrar; the free `*.onrender.com` addresses work for staging) and bandwidth beyond the plans' included amounts.

## When the private beta opens to real customers (for later approval)

| Part | Change | Monthly cost | Source |
|---|---|---|---|
| Web app | Vercel Pro (commercial use; includes a USD 20 usage credit) or keep Render Starter | USD 20 per developer seat, or USD 7 | [Vercel pricing](https://vercel.com/pricing) |
| Database | Neon Launch (pay as you go, no minimum: USD 0.106 per CU-hour, USD 0.35 per GB-month; Neon estimates about USD 15 for a small database) | about USD 15, usage-based | [Neon plans](https://neon.com/docs/introduction/plans), [Neon pricing](https://neon.com/pricing) |
| Email | Resend Pro (50,000 emails a month) only if Free's 100 a day is not enough | USD 20 | [Resend pricing](https://resend.com/pricing) |

Typical beta total: **about USD 36–64 a month plus AI**, depending on these choices.

## Approval checklist (founder)
- [ ] Approve the staging services and their monthly cost above.
- [ ] Create the accounts (Render, Neon, Resend) yourself; Omniop never holds your passwords or card details.
- [ ] Verify a sending domain in Resend (needs a domain you own, or use Resend's test sender for staging only).
- [ ] Decide who the admins are (`ADMIN_EMAILS`).

## Runbook (once approved)
1. **Database:** create a Neon project; enable `vector` (the first migration does this); copy the connection string.
2. **Secrets** (in each Render service's environment, never in the repository): `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `KEY_ENCRYPTION_KEY` (`openssl rand -base64 32`), `GEMINI_API_KEY`, `ADMIN_EMAILS`, `WEB_ORIGIN` (the web app's https address), `MAIL_TRANSPORT` and the email provider settings once the provider is added (KI-22), `TRUST_PROXY` (the web service's private network range) and `API_INTERNAL_URL` on the web service.
3. **Migrate:** run the `migrate` image once against the database (`docker build --target migrate .`, then run it with `DATABASE_URL`).
4. **Deploy:** the `api`, `worker` and `web` images from the same commit. The API refuses to start if its configuration is incomplete, and says which setting is wrong.
5. **Check:** `scripts/smoke.sh <web-url> <api-url>` must print "Smoke check passed"; then sign in as an admin, open `/admin` and confirm the System panel shows the database working and the catalog ingested.
6. **Catalog:** the worker ingests the model catalog daily; run `pnpm registry:ingest` once from the migrate image for the first data.

## Rollback
- Images are tagged by commit; redeploy the previous tag for `api`, `worker` and `web`.
- Migrations only add (ADR: forward-only); a rollback of code never needs a database rollback. Neon keeps a history window for point-in-time restore on paid plans.
