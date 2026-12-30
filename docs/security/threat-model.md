# Threat model

_Last updated: 2026-12-03 (Slice 6: project intelligence)_

Living document: each slice that adds an entry point or stores new data updates it. Every control below names the test that holds it in place.

## What we protect
- **Accounts and sessions:** who someone is, and the cookie that proves it.
- **Personal data:** email addresses (accounts, waitlist, invites), drafts of what people want to build, privacy choices and their history, sign-in metadata (IP address, browser).
- **The beta gate:** only invited people (and admins) can create accounts.
- **Admin powers:** inviting and revoking; pausing AI.
- **Conversations:** what people ask Omniop and its replies (kept until deleted, never used for training).
- **The AI budget:** Omniop's own AI spend, capped at USD 10 a month, and the provider key that spends it.
- **People's own provider keys (ProofLab):** they spend the person's money; examples and replies are their private data.

## Entry points
| Entry point | Who can reach it | Notes |
|---|---|---|
| `/api/v1/auth/*` (Better Auth, proxied to `/v1/auth/*`) | Anyone | Email codes, Google/GitHub, sign-out |
| `POST /v1/waitlist` | Anyone | Email and an optional note |
| `GET /v1/viewer`, `GET /v1/sign-in-methods` | Anyone | Who is viewing (or nobody); available methods |
| `/v1/me`, `/v1/me/privacy`, `/v1/me/export`, `DELETE /v1/me`, `/v1/drafts/:key` | Signed-in people | Always scoped to the session's person and workspace |
| `/v1/projects/*` | Signed-in people | Project intake (one guarded model call), briefs, answers; scoped to the session's workspace |
| `/v1/models/*` | Signed-in people | Read-only registry facts |
| `/v1/prooflab/*`, `/v1/projects/:id/prooflab/*` | Signed-in people | Keys (write-only), examples and runs; scoped to the session's workspace |
| `/v1/projects/:id/watch*` | Signed-in people | Stack Watch; scoped to the session's workspace; reads public catalog facts only |
| `/v1/projects/:id/handoffs*` | Signed-in people | Approved packages and downloads; scoped to the session's workspace; never contain keys |
| `/v1/chat/*` | Signed-in people | Conversations and streaming replies; always scoped to the session's workspace |
| `/v1/admin/*` | Admins (from `ADMIN_EMAILS`) | Waitlist, invites, registry, AI spend and the pause switch |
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
| Running up the AI bill (one person, many people at once, or a stuck stream) | Every call reserves its worst case (all input bytes as tokens plus every allowed output token, at the highest current registry price) under one PostgreSQL advisory lock before it starts; monthly cap, per-person daily USD limit and daily message limit; admin pause switch; a stopped reply is charged at its worst case | `never passes the cap under concurrency: 20 parallel calls, room for 5` (13 get through without the lock), guard and chat integration tests |
| Calling a model nobody can price | The guard refuses models without registry input and output prices | `never calls a model the registry cannot price` |
| Reading or writing another workspace's conversation | Workspace from the session; composite foreign keys tie every message and feedback row to its conversation's workspace in the database | `another workspace's conversation is invisible to every operation, even by id`, `another person's conversation and messages are 404 everywhere` |
| Prompt injection through a conversation | The system prompt tells the model to treat instructions inside the conversation as conversation; the model has no tools, secrets or data access in this slice | (design; tools arrive with later slices and get their own controls) |
| A reply carrying script or a malicious link | Replies render as Markdown without raw HTML; only http(s) and mailto links survive, opened with `noopener` | `never renders raw HTML`, `keeps web and email links, drops script links` |
| Message contents in logs | Chat routes log the request path only; provider errors carry a kind, never text | `logs never contain what people wrote or what the model replied`, `error messages never carry the prompt` |
| The provider key leaking | The key lives only in the API's environment, is used only inside the Gemini adapter and is never sent to the browser or logged | config and adapter tests; key absent from web bundles by construction |
| The scripted fake provider reaching production | Configuration refuses `AI_PROVIDER=fake` unless `NODE_ENV` is explicitly development or test | `allows the scripted fake provider only in development and tests` |
| A project description that tries to steer the model | The description is delimited as data and the instruction says never to follow it; output must validate against a strict schema with a fixed vocabulary, or nothing is saved; a stated fact must quote the description | `gives up after a second invalid reply, even when the description asks for something else`, `downgrades a stated fact whose quote is not in the description` |
| A client claiming a fact was stated | Edits pass through `markEdits`: changed or new facts become `edited` | `a client cannot claim that a new fact was stated` |
| One person's traffic exhausting everyone's rate limit behind the web proxy; spoofed `X-Forwarded-For` | Limits keyed per session (hashed cookie), else client address; forwarded addresses are honoured only from proxies listed in `TRUST_PROXY`, or from the one header named in `CLIENT_IP_HEADER` that the host's edge always sets itself (KI-127) | `signed-in people each get their own budget, even from one address`, `anonymous visitors are told apart by the forwarded address only when the proxy is trusted` |
| A person's provider key leaking | Checked with a free call, envelope-encrypted (AES-256-GCM, bound to workspace and provider), never returned, logged or exported; SDK errors are translated without their messages | `stores a checked key encrypted and never shows, logs or exports it`, vault tests, adapter tests |
| A run spending more than the person allowed | Worst case checked before starting; before each call, measured spend plus that call's worst case must fit the limit; confirmation above USD 0.50 or 20 calls; 80 calls, 10 minutes | `stops before a call that could pass the spend limit`, `asks before large runs…` |
| A model reply attacking the page | Replies are untrusted data: compared by deterministic checks, shown as plain text, never as markup | `RunPanel` test renders a reply containing tags as text |
| Checked code leaving the person's computer, or a found key being repeated | ArchCompiler reads code in the browser or a terminal and sends only model names; keys are cut to their first characters in every report | `tests/e2e/check.spec.ts` looks for the code in every request; the engine's test looks for the key in the report and the brief |
| Checked code that tries to instruct the person's coding tool | The brief quotes code as indented lines and says quoted code is data; GitHub notes are escaped | `cli-parts.test.ts`, `check.test.ts` |
| A handoff leaking secrets or presenting guesses as facts | Snapshots never read keys; unknowns are listed as To decide; Markdown is rendered as elements, never HTML | `approves an option into an immutable, downloadable version with nothing invented or secret`, `Markdown` test |
| Probing routes for what they accept | Guards run before input validation on every route | `every admin route refuses people who are not admins` (walks all `/v1/admin/*` routes with invalid bodies) |
| A lost device or a bad actor staying signed in | Sign out of all other devices; admins suspend people (sessions end, every sign-in method refused, surviving sessions ignored) | `signing out everywhere ends every other session`, `a suspended person is signed out, cannot sign in again, and can be restored` |
| Clickjacking, content sniffing, injected resources in the web app | Content security policy (default `self`, no framing, no objects), nosniff, referrer and permissions policies | `the web app sends strict security headers on every page`, `pages load without content-security-policy errors` |
| One account exhausting shared resources | Plan limits per workspace (projects, designs, test runs, handoffs per day) on top of rate limits and the AI cap | `refuses plainly once a beta limit is reached` |
| Test runs wiping a real database | The reset helper refuses any database whose name does not end in `_test`, before connecting | `resetTestDatabase` unit test |

## Residual risks (accepted for the private beta, with a plan)
- **Client addresses come from `X-Forwarded-For`.** Behind the web proxy that is right, but if the API is reachable directly, a caller can choose their address and dodge per-address limits. Codes still need eligibility, expire in 5 minutes and allow 3 attempts. Plan: private networking or `trustedProxies` before staging (KI-8, KI-23).
- **Rate-limit counters live in memory, per process.** Several API instances multiply the limits (KI-13, KI-21).
- **ProofLab runs live in the API process:** a restart interrupts them (KI-55); the master key has no rotation yet (KI-54).
- **The content security policy allows inline scripts** (KI-66).
- **Google and GitHub sign-in are untested against the real providers** (KI-24).
- **List prices are counted even when a free tier applies,** so recorded spend may overstate the bill (KI-35); the cap errs on the safe side.
- **A stopped reply is charged at its worst case** because the provider keeps generating after a client-side abort; the ledger marks these as estimates.
