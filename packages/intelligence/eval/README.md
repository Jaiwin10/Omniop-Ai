# Extraction evaluation set

Twelve short product descriptions written for Omniop's tests (not customer data), each labelled with the capabilities a careful reader would list from the capability vocabulary in `packages/contracts/src/project.ts`. Labels list what the description asks for; reasonable extra capabilities count against precision, so precision is a lower bound.

Run (opt-in, makes 12–24 small paid calls to the default chat model):

```bash
LIVE_PROVIDER_TESTS=1 GEMINI_API_KEY=… pnpm exec vitest run --project unit packages/intelligence/src/extract.live.test.ts
```

Results are recorded in `TEST_STATUS.md` with the date, model, token counts and cost at registry prices.
