# ArchCompiler: does the code follow the plan?

_2026-12-23. Asked for by the founder together with ChronoTwin. Builds on `2026-12-23-chronotwin-design.md`._

## Why
Omniop's plan says which model to use and which limits to build. Then someone, often an AI coding tool, writes the code, and nothing checks that the two still agree. A dearer model, a loop without an end or a date at the top of the instructions costs money every day without failing a test.

Tools that look for expensive AI calls exist. They judge code against general advice. None of them knows what was planned. Omniop does, so that is what this feature is built around.

## What a person gets
1. **Drop in code, get a list.** Files or a folder, in the browser. Python, JavaScript and TypeScript.
2. **Private by design.** The code is read on their own computer. Only the names of the models found are sent to Omniop, to look up public prices. Nothing about the code is stored.
3. **The plan, checked.** On a project: which planned limits are in the code, which are missing, and every model that is not the planned one, with what it costs compared to the plan.
4. **Findings that explain themselves.** Where, why it matters, what to do. In three levels: fix this, check this, good to know.
5. **Fixes.** Where a change is mechanical (an output limit, the planned model), the fixed file is ready to download. For the rest, one button copies a brief for an AI coding tool.
6. **Everywhere code is written.** One file, `omniop-check.mjs`, runs the same check in a terminal, so also in VS Code, Claude Code, Cursor and GitHub, where findings appear on the lines of a pull request.
7. **Without a project too.** `/check` is open to everyone.

## What it looks for
| Area | Finding |
|---|---|
| Plan and price | a model that is not in the plan; a retired, retiring or unknown model; a name that moves to newer models by itself; a model name written in many places |
| Runaway cost | no limit on the answer's length, or one above the plan; an AI loop without an end; more retries or steps than planned; one AI call for each item of a list |
| Caching | something that changes every time (date, random id) inside the fixed instructions; tools in an order that changes; long fixed instructions to a provider that only caches when asked |
| Safety | a key written in the code; a key or AI client in the browser; an address that calls AI without a visible sign-in check; no visible limit on use; what a person typed placed inside the instructions |

## How it works
- `packages/archcompiler` reads each file into a syntax tree with Lezer (MIT, small, runs in browsers and Node) and collects facts: AI calls with their settings, loops, endpoints, keys. Rules then compare the facts with each other, the plan and the catalogue. It is reading, not running: the code is never executed, and no AI is called.
- `sdks.ts` is the one table of how known libraries are called. It names providers' SDKs but contacts none, so the rule that provider code lives in `packages/providers` is not broken.
- The plan comes from `omniop-decision.json` in the build package, or from the project page.
- `GET /v1/models/find` answers public facts about up to 50 model names.

## Rules it keeps
- It says what it saw and what it cannot see. "No sign-in check in this file" is not "this is open": such findings are "check this".
- A key it finds is never shown in full, anywhere.
- Prices and retirement dates come only from the catalogue, with their source and date.
- A fix is offered only when it is certain which characters to change.
- An empty list means "nothing on this list was found", never "your code is safe".

## Not in this version
- Publishing to npm or the GitHub marketplace (needs the founders' approval).
- Opening pull requests by itself (needs write access to people's repositories).
- Other languages, and following a value through several functions.
