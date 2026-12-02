# Known issues and open questions

| # | Issue | Impact | Plan |
|---|---|---|---|
| KI-1 | OpenRouter's terms reportedly restrict scraping and competing services (per a third-party summary) | Its live data may not be usable commercially | Legal review before ingesting OpenRouter data into the product; until then, official sources + MIT/CC-BY data only |
| KI-2 | Artificial Analysis free API requires attribution; commercial redistribution needs a paid package | Independent quality/speed data unavailable at launch | Link out only; consider licensing later (needs founder approval) |
| KI-3 | GPT-5 family expiry date (2026-12-11) and GPT-6.2 / Gemini 4 prices come from a third-party listing | Must not appear as verified facts | Verify against official provider pages during Slice 3 |
| KI-4 | Local PostgreSQL is 16 (pgvector 0.6) while CI/production target 17 | Minor feature differences | Avoid version-specific features; see ADR-015 |
| KI-5 | No Docker daemon in the development container | Testcontainers unavailable locally | Native PostgreSQL locally; service containers in CI |
| KI-6 | Name "Omniop" not yet cleared (near matches: OmniOps, OmniAI, Omni AI, Google's Gemini Omni) | Brand risk | Formal trademark and domain checks before public branding (founder decision) |
| KI-7 | TypeScript 7.0 not adopted | None now | Revisit when typescript-eslint and framework tooling support it (ADR-009) |
| KI-8 | Rate limiting keys on the connecting IP; behind Vercel or a load balancer every request would share the proxy's IP | Limits would apply to all users together | Configure Fastify `trustProxy` for the chosen host before staging (Slice 13) |
| KI-9 | A readiness check that times out returns promptly, but its database query keeps running until PostgreSQL's own timeouts | A hung database can hold pool connections | Set pool connection and statement timeouts when production database settings are chosen (Slice 13) |
| KI-10 | Bundled deployables (API, worker) must declare every npm package their workspace packages use at runtime | A missing declaration fails at startup | Caught by the end-to-end test, which runs the built API; keep shared versions in the pnpm catalog |
| KI-11 | Production migrations currently run through `tsx` (`pnpm db:migrate`) | The release step needs dev dependencies | Ship a compiled migration entry point with the deployment setup (Slice 13) |
| KI-12 | Next.js resolves the `/api` proxy target (`API_INTERNAL_URL`) at **build time** | A production build made without it proxies to localhost | Set `API_INTERNAL_URL` in the web build environment (Slice 13 deployment) |
| KI-13 | Rate-limit counters are in memory, per API instance | Effective limits multiply with instance count | Shared store (PostgreSQL or Redis) when running more than one instance (Slice 13) |
| KI-14 | Readiness responses include check details (pgvector version, latencies) and `/v1/openapi.json` is public | Minor information disclosure | Decide production exposure policy before public launch (Slice 13) |
| KI-15 | `WEB_ORIGIN` accepts any URL scheme | Operator misconfiguration only | Restrict to http(s) when CORS/auth starts using it (Slice 2) |
| KI-16 | Local PostgreSQL stops when the development container restarts | The API reports "not ready" and `/status` shows degraded until restarted | Run `./scripts/dev-db.sh` after a restart (development only) |
| KI-17 | Planning and chat are not built yet | The welcome prompt saves the description on the device and says so; nothing is sent anywhere | Chat in Slice 4, project understanding in Slice 7 |
| KI-18 | The welcome draft is kept in the browser's local storage until the person clears the text | On a shared computer, the next person using the same browser profile could read it | Slice 2: move drafts into the signed-in workspace and offer a clear option |
| KI-19 | End-to-end tests run in Chromium only | Safari (including iOS) and Firefox rendering is not yet verified; the stack needs Safari 16.4+ (Tailwind 4) | Add WebKit and Firefox projects to Playwright during hardening (Slice 13), earlier if a Safari issue is reported |
| KI-20 | The caret flight is timed from hydration, not first paint | On a slow device it can land shortly after the 1.6 s choreography (it is skipped if the visitor is already interacting) | Acceptable; revisit if field data shows slow hydration |

