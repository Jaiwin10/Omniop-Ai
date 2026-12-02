# Registry fixtures

Unmodified excerpts of real source data, used by tests so they never touch the network.

| File | Source | Retrieved | Licence |
|---|---|---|---|
| `models-dev.json` | https://models.dev/api.json (providers `google`, `openai`, `anthropic`, `deepseek`; a few models each) | 2026-12-02 | MIT (models.dev) |
| `litellm.json` | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json (nine entries, including `sample_spec` and one unmapped provider) | 2026-12-02 | MIT (LiteLLM, outside `enterprise/`) |

They contain one real disagreement: `gemini-2.5-pro` costs $0.75 / $3.75 per million input/output tokens on models.dev and $1.25 / $10 on LiteLLM.
