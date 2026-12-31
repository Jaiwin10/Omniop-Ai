# Extraction evaluation set

`cases.json` holds 58 short messages written for Omniop's tests (not customer data): 48 product
descriptions and 10 messages that are not projects (greetings, thanks, general questions). Each
case belongs to one part:

- **dev** (34 cases): used while changing the prompt.
- **holdout** (24 cases, all new on 2026-12-29): used only to confirm a change, never to choose
  one, so a change that only fits the dev cases shows up.

## How a project case is labelled

- `required`: what a careful reader must list from the capability vocabulary in
  `packages/contracts/src/project.ts`: the product's main job and every part the description
  names. A group such as `["text_generation", "chat_assistant"]` means any one of them does the job.
- `acceptable`: reasonable extras (usually accounts, storage and similar basics). They are neither
  credited nor counted as wrong.
- Anything else listed is **wrong**. A wrong part that needs AI matters most: each adds a model and
  a cost to the plan.
- `facts`: only what the description states or clearly implies (people per month, requests per
  person, budget and currency, languages, sensitive data, where data must stay, response speed,
  integrations, constraints). A number the brief assumes although nobody gave it counts as
  **invented**.

## Run it

Opt-in, on the real model, through the spend guard as workflow `evaluation` (about 60 small calls
for all 58 cases, under USD 0.05 at list prices):

```bash
DATABASE_URL=… GEMINI_API_KEY=… pnpm eval:extraction --split dev --out /tmp/extraction.json
```

Options: `--split dev|holdout|all`, `--only id,id`, `--repeat n`, `--model id`, `--pause-ms n`
(default 5000, under the free plan's per-minute limit) and `--system file`, which tries another
system prompt without changing the code (the prompt's fingerprint is in the report). The run stops
on its own after two provider errors in a row, which usually means the daily quota is used up.

The report gives, overall and per part: right project-or-not decisions, unusable replies, recall
of required parts (all and AI only), wrong parts per brief (all and AI only), facts right,
invented numbers, calls, tokens, cost and time per call. Results are recorded in
`TEST_STATUS.md` with the date, model and prompt fingerprint.

The chat has its own set and command: `apps/api/src/modules/chat/eval/` and `pnpm eval:chat`.
