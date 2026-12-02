# Discovery & Research Summary (2026-12-02)

Condensed record of the founding discovery report, kept in the repository so decisions survive any session. Items marked ✅ were measured directly on 2026-12-02; web claims link to sources at the end. Third-party figures not yet checked against official sources are labelled.

## Key conclusions
1. **Wedge:** project-level architecture decisions + whole-stack cost (runtime, infrastructure, hidden, development) + traceable evidence + re-evaluation when the market changes. No tool found that models a whole architecture's cost end-to-end with provenance.
2. **Real competitor:** general assistants (ChatGPT, Claude, Gemini, Perplexity) with web search. Omniop must win on verified dated data, reproducible maths, and saved decisions that get re-checked.
3. **Do not build:** a routing product (crowded, consolidating), an evaluation platform (crowded, consolidating), a standalone leaderboard (solved). Deprecation scanners and model-picker plug-ins for AI coding tools already exist as small tools; Omniop's versions must re-price and re-plan whole architectures.
4. **The data layer is the moat and the main operating risk.**

## Market measurements ✅
- OpenRouter lists 469 models from 66 model makers; 21–38 distinct models were added per month from July to November 2026 (about one a day).
- Paid output prices range from $0.03 to $180 per million tokens (median $1.80).
- 18 listed models carry announced end dates; the GPT-5 family (GPT-5, mini, nano, pro) is listed as expiring 2026-12-11 (per OpenRouter; verify with OpenAI).
- OpenRouter uses about a dozen price dimensions (cache reads/writes incl. 1-hour writes, reasoning, audio, image, web search), batch variants at roughly half price, and placeholder values for dynamic router pricing.
- Cross-source price disagreement for 127 models from six major providers: >1% difference for 7.6% of matches with OpenRouter and 4.5% with LiteLLM (e.g. DeepSeek V4 Pro $0.66 vs $1.32 input; Gemini 2.5 Pro $0.75 vs $1.25). Causes: tiers, promotions, batch rates, third-party hosts vs original provider, stale data.

## Flagship snapshot (per million tokens, input / output)
| Provider | Model | Price | Source status |
|---|---|---|---|
| Anthropic | Claude Fable 5.2 | $8 / $40 | Official |
| Anthropic | Claude Opus 5.5 | $4 / $20 | Official |
| Anthropic | Claude Sonnet 5.5 | $2 / $10 | Official |
| Anthropic | Claude Haiku 5.5 | $0.10 / $0.50 (≤100K-token prompts; $0.50 / $2.50 above) | Official |
| OpenAI | GPT-6.2 "sol" | $2 / $10 | Third-party listing, unverified |
| OpenAI | GPT-6.2 "astra" | $8 / $40 | Third-party listing, unverified |
| Google | Gemini 4 "hydrogen" / "neon" / "carbon" | $1.50/$7.50 · $3/$15 · $4/$20 | Third-party listing, unverified |

## Data sources and terms
| Source | Reachable ✅ | Provides | Terms / caveats |
|---|---|---|---|
| Provider model-list APIs | Gemini ✅ (65 models) | Official names, limits, capabilities | No prices; keys needed |
| models.dev | ✅ 326 providers, 9,793 entries | Prices, limits, modalities, open weights, release dates | MIT; community-maintained, can lag |
| LiteLLM price file | ✅ 7,234 entries, 164 providers | Prices incl. image/audio/embeddings | MIT |
| OpenRouter API | ✅ 469 models | Live prices, expiry dates, supported parameters | Terms reportedly bar scraping/competing services (third-party summary): **legal review before commercial use** |
| Artificial Analysis | not tested | Independent quality/speed/price | Free API requires attribution; commercial redistribution needs a paid package; v1 Data API returns 410 from 2026-12-10 |
| Epoch AI | ✅ | Benchmark data | CC-BY |
| LMArena | not tested | Human-preference rankings | Licence unverified; methodology critiques ("The Leaderboard Illusion") |
| Hugging Face Hub, deps.dev, npm/PyPI, OSV | ✅ | Open-weight licences; library versions; advisories (45 affect next@16.0.0) | Open APIs |

## Competitor landscape (summary)
| Category | Players | Gap for Omniop |
|---|---|---|
| General assistants | ChatGPT, Claude, Gemini, Perplexity | Unverified prices, no reproducible maths, no memory/monitoring |
| Catalogs & leaderboards | OpenRouter, Artificial Analysis, LMArena, Epoch AI, models.dev | Per-model, not per-project |
| Cost calculators | CloudZero, apicalculators.com, flaviocopes, others | Model calls only; no end-to-end architecture cost |
| Routers/gateways | OpenRouter, LiteLLM, Cloudflare AI Gateway, Portkey (→ Palo Alto Networks), Not Diamond, Martian | Crowded; recommend rather than compete |
| Evals/observability | Braintrust, LangSmith, Langfuse (→ ClickHouse), Promptfoo (→ OpenAI), Helicone | Crowded; use internally only |
| Stack generators | Upgrowth Agent Stack Selector, App Stack Builder, StackMaxxer, ArchitectGBT, WhichModel, Modelglass | Closest competitors; shallow, unsourced, no persistence |
| Deprecation scanners | model-rot, depdesk, llm-model-deprecation, LLM Status | Flag only; no re-pricing/re-planning |
| App builders / coding agents | Lovable, Bolt, v0, Replit, Claude Code, Cursor, Codex | Channel: Omniop decisions should feed into them |

## Founder decisions (2026-12-02)
See the design spec §4: repository `omniop-ai`; audience incl. non-technical users; India base, global English product; managed hosting with cost approval first; Gemini for development; provider independence; USD 10/month AI hard cap; private invite-only beta with waitlist; approved privacy defaults; original dark-first brand; no purchases without approval.

## Sources
- Stack generators: [Upgrowth](https://upgrowth.in/ai-powered-tools/ai-agent-stack-selector) · [App Stack Builder](https://similarlabs.com/p/appstackbuilder-ai-tech-stack-generator) · [StackMaxxer](https://devpost.com/software/stackmaxxer) · [ArchitectGBT](https://www.producthunt.com/p/self-promotion/introducing-architectgbt-find-your-perfect-ai-model-in-60-seconds-with-smart-recommendations)
- Cost calculators: [apicalculators.com](https://apicalculators.com/) · [flaviocopes](https://flaviocopes.com/tools/inference-cost/) · [CloudZero](https://www.cloudzero.com/blog/llm-cost-calculator/)
- Routing: [OpenRouter $113M](https://siliconangle.com/2026/05/26/openrouter-raises-113m-bring-order-enterprise-ai-inference-routing/) · [Portkey acquisition](https://techcrunch.com/?p=2629468) · [LLM gateways 2026](https://dev.to/moksh/llm-gateways-in-2026-openrouter-litellm-portkey-and-cloudflare-compared-4le) · [Axios: routing and the labs](https://axios.com/2026/08/25/routing-is-coming-for-the-frontier-ai-labs) · [PitchBook: routers](https://pitchbook.com/news/articles/everyone-is-building-ai-routers-are-they-a-dead-end)
- Evals: [OpenAI to acquire Promptfoo](https://www.securityweek.com/openai-to-acquire-ai-security-startup-promptfoo/) · [Observability acquisitions](https://www.developersdigest.tech/blog/llm-observability-acquisitions-2026) · [Eval market map](https://agentmarketcap.ai/blog/2026/04/11/ai-agent-evaluation-startup-market-map-2026)
- Data sources: [Artificial Analysis docs](https://artificialanalysis.ai/documentation) · [AA Data API](https://artificialanalysis.ai/data-api) · [models.dev](https://github.com/sst/models.dev) · [Epoch AI data](https://epoch.ai/benchmarks/use-this-data) · [LMArena dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) · [The Leaderboard Illusion](https://arxiv.org/pdf/2504.20879) · [OpenRouter terms](https://openrouter.ai/terms) · [Terms summary (third party)](https://conductatlas.com/platform/openrouter/openrouter-terms-of-service/)
- Deprecation & model-picker tools: [model-rot](https://github.com/corteus/model-rot) · [depdesk](https://pypi.org/project/depdesk/) · [llm-model-deprecation](https://pypi.org/project/llm-model-deprecation/) · [LLM Status](https://toolradar.com/tools/llm-status) · [OpenRouter MCP](https://openrouter.ai/blog/announcements/openrouter-mcp-server/) · [WhichModel](https://mcpservers.org/servers/which-model/whichmodel-mcp) · [Modelglass](https://mcpservers.org/servers/modelglass-com-au-mcp)
- Margins: [SaaStr](https://www.saastr.com/have-ai-gross-margins-really-turned-the-corner/) · [CloudZero](https://www.cloudzero.com/blog/ai-gross-margin) · [Axios](https://axios.com/2026/03/12/ai-models-costs-ipo-pricing) · [Mayfield](https://www.mayfield.com/?p=5291)
- Stack: [Next.js security release Nov 2026](https://nextjs.org/blog/upcoming-nextjs-security-release-november-2026) · [Drizzle v1 changes](https://orm.drizzle.team/docs/v0-v1-changes) · [Better Auth organizations](https://better-auth.com/docs/plugins/organization)
- Name check: [OmniOps](https://aitools-main-fajlzj.laravel.cloud/tools/omniops) · [Gemini Omni](https://deepmind.google/models/gemini-omni/)
