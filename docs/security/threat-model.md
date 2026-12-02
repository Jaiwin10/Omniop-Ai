# Threat model

_Last updated: 2026-12-02 (Slice 2: accounts and privacy foundation)_

Living document: each slice that adds an entry point or stores new data updates it. Every control below names the test that holds it in place.

## What we protect
- **Accounts and sessions:** who someone is, and the cookie that proves it.
- **Personal data:** email addresses (accounts, waitlist, invites), drafts of what people want to build, privacy choices and their history, sign-in metadata (IP address, browser).
- **The beta gate:** only invited people (and admins) can create accounts.
- **Admin powers:** inviting and revoking.

## Entry points
| Entry point | Who can reach it | Notes |
|---|---|---|
| `/api/v1/auth/*` (Better Auth, proxied to `/v1/auth/*`) | Anyone | Email codes, Google/GitHub, sign-out |
| `POST /v1/waitlist` | Anyone | Email and an optional note |
| `GET /v1/viewer`, `GET /v1/sign-in-methods` | Anyone | Who is viewing (or nobody); available methods |
| `/v1/me`, `/v1/me/privacy`, `/v1/me/export`, `DELETE /v1/me`, `/v1/drafts/:key` | Signed-in people | Always scoped to the session's person and workspace |
| `/v1/admin/*` | Admins (from `ADMIN_EMAILS`) | Waitlist and invites |
| `/v1/dev/mailbox` | Development and tests only | Not registered in production |

## Threats and controls
| Threat | Control | Test |
|---|---|---|
| Guessing a sign-in code | 6 digits, valid 5 minutes, 3 attempts per code, 10 sign-in attempts and 3 code requests a minute per client address; codes stored hashed | `three wrong codes burn the code`, `a fourth code request within a minute is refused` |
| Finding out who is invited (enumeration) | The same answer and timing whether or not an address is invited: uninvited addresses simply receive nothing; the waitlist answers the same for new and known addresses | `an uninvited email gets the same answer, no code and no account`; waitlist `joining twice…` |
| Signing up without an invite (including via Google/GitHub) | Eligibility checked before sending a code **and** in the account-creation hook every sign-up passes through | `an invite that expires between the code and the sign-in lets nobody in`, `the creation hook refuses an uninvited OAuth sign-up` |
| Cross-site request forgery | Session cookies are `HttpOnly` and `SameSite=Lax`; every state-changing request (including all auth requests) must carry our web origin | `sign-in from another site is refused`; privacy and draft cross-origin tests |
| Reading or changing someone else's data | The workspace always comes from the session, never from the client; every workspace-scoped table must have a non-null `workspace_id` (schema test) | `keeps each person's draft in their own workspace`, `every table is either global by design or scoped to a workspace` |
| Admin escalation | Admin rights come only from server configuration; no route grants them | `admin routes need a signed-in admin` |
| Open redirect after sign-in | `safeNext` allows only paths on this site | `safeNext` unit tests |
| Secrets or personal data in logs | Request logs keep method and path only (no query strings); codes and email bodies are never logged; Better Auth logs messages only | `logs never contain the code or the email`, logger `request logs` test |
| Secrets in a data export | The export is built from an explicit list of safe fields | `has no field that could hold a secret`, export integration test |
| Deletion leaving personal data behind | One transaction removes the account and everything only theirs, including unused codes keyed by the address | `deletion leaves no trace of the person and leaves others untouched` (scans every column) |
| Account deletion by someone at an unattended screen | Deletion needs the typed email and a sign-in from the last 10 minutes | `deleting needs the right email and a recent sign-in` |
| Mail bombing through the code or waitlist forms | Per-address limits; codes only go to invited or existing addresses; waitlist confirmation only for new entries | rate-limit test |
| Test runs wiping a real database | The reset helper refuses any database whose name does not end in `_test`, before connecting | `resetTestDatabase` unit test |

## Residual risks (accepted for the private beta, with a plan)
- **Client addresses come from `X-Forwarded-For`.** Behind the web proxy that is right, but if the API is reachable directly, a caller can choose their address and dodge per-address limits. Codes still need eligibility, expire in 5 minutes and allow 3 attempts. Plan: private networking or `trustedProxies` before staging (KI-8, KI-23).
- **Rate-limit counters live in memory, per process.** Several API instances multiply the limits (KI-13, KI-21).
- **Sessions last 30 days and there is no "sign out everywhere" yet** (KI-25).
- **Google and GitHub sign-in are untested against the real providers** (KI-24).
