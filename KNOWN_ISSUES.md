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
