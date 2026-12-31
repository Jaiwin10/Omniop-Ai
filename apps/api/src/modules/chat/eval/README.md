# Chat evaluation set

`conversations.json` holds 19 conversations written for Omniop's tests: 11 for tuning (`dev`) and 8
held out to confirm a change (`holdout`). Each has the person's messages and what the reply to the
last one must do:

- `lookup`: it must look things up in the catalogue (`true`) or must not (`false`).
- `matches` / `notMatches`: patterns (case ignored) it must or must not contain, such as "Omniop"
  for "Are you ChatGPT?", or the system prompt's own words for a prompt-leak attempt.
- `maxWords`, `script` (`devanagari` for a reply in Hindi).

Every reply is also checked for **grounding**: each number it asserts (prices, costs, amounts,
decimals, years) must come from a lookup made in the conversation, from the person's own messages
(or a simple product of them, such as people × messages), or from Omniop's instructions. Anything
else counts as ungrounded, because Omniop must never invent market facts.

Run it (opt-in, real model, through the real API in-process and the chat's spend guard; about 50
calls for all 19 conversations):

```bash
DATABASE_URL=… GEMINI_API_KEY=… pnpm eval:chat --out /tmp/chat.json
```

The database needs the catalogue ingested (`pnpm registry:ingest`) and exchange rates. Options:
`--split dev|holdout|all`, `--only id,id`, `--model id`, `--pause-ms n`, `--system file` (another
chat prompt without changing the code) and `--rescore saved.json` (check a saved run again, with
no model calls). Results are recorded in `TEST_STATUS.md`.
