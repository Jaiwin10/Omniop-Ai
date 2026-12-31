# Test status

Actual results only. A feature is complete when its acceptance checks pass and are recorded here with the date and command used.

## Omniop's AI tuned by measurement (2026-12-29 to 2026-12-30, branch `claude/adoring-shannon-en82hu`, ADR-075, KI-132 to KI-136)
All model runs on `gemini-3.5-flash-lite` (free key), through the spend guard. One run per prompt unless stated; runs vary a little from one to the next (KI-134).
| Check | How | Result |
|---|---|---|
| Can Gemini be fine-tuned? | Gemini API model list and `tunedModels` on the development key | No model offers `createTunedModel`; `tunedModels` answers 501 Not Implemented |
| Plan making, current prompt | `pnpm eval:extraction --system <prompt on main>` (65 cases, prompt `a1480d1493aa`) | Project or not 65/65; required parts 112/116 (96.6 %); wrong AI parts 5 in 51 briefs; facts 50/59 (84.7 %); invented numbers 1; repair calls 1; 66 calls, USD 0.056, 5.4 s a call |
| Plan making, tuned | `pnpm eval:extraction` (prompt `3bae969cb34b`) | Project or not 65/65; required parts 114/116 (98.3 %); wrong AI parts 3 in 51; facts 56/59 (94.9 %); invented numbers 0; repair calls 0; 65 calls, USD 0.070, 4.2 s a call |
| Holdout only (30 cases never used to tune) | the same two runs | Required parts 47/48 → 48/48; wrong AI parts 2 in 22 → 0; facts 26/31 → 28/31; invented numbers 1 → 0; project or not 30/30 both |
| Project or not, repeated | 9 tuning cases × 3 runs | Tuned prompt 27/27. An earlier candidate turned "what's the cheapest model for summarising PDFs?" into a project 2 times in 3 (the prompt on main: 0 in 3), and another turned "Can I build a resume screener for free?" away 3 times in 3; both fixed before the final runs |
| What changed, in words | per-case reports | Volumes of work are no longer read as people (4 cases); "replies with a spoken correction" and "explanations" now get a writing part; invoices count as payments; a capability written as `chat_assistant (AI)` is read; money comes with its currency |
| Chat, current prompt | `pnpm eval:chat` (19 conversations, prompt `c086ecf6f6bb`) | 15/19 (tuning 8/11, holdout 7/8). All 4 cost replies used token sizes the model made up (1,000 / 500, or 500 / 250): 7 ungrounded numbers |
| Chat, tuned | `pnpm eval:chat` (prompt `e141309ecca4`, cost tools with typical sizes) | 17/19 (tuning 11/11, holdout 6/8), 0 ungrounded numbers. Holdout: the Hindi cost question hit the day's quota (`provider_busy`); the DeepSeek V4 Flash question priced a reseller's copy without saying DeepSeek retired it (KI-136) |
| Retired models in the cost tool | `estimate_cost` against the real catalogue (no model calls) | DeepInfra's DeepSeek V4 Flash: "deepseek retired it on 2026-09-10"; DeepSeek's own listing and GPT-5 mini: retired; Claude Haiku 4.5: nothing added. Live chat re-run still to do (quota) |
| Unit and lint | `pnpm check` | 756 passed, 2 skipped; lint clean on every changed file |
| Database | `pnpm test:integration` (omniop_test) | 228/228 (48 files) |
| Chat, tuned, live re-run (2026-12-31) | `pnpm eval:chat` after the retirement guard; the GPT-9 Ultra pattern now also accepts "not currently listed" (the current prompt's reply passes it too) | 18/19 (tuning 10/11, holdout 8/8), 1 ungrounded number: asked about free models, one reply assumed "1,000 requests per month" nobody gave. DeepSeek V4 Flash now opens with "retired on 10 September 2026"; the Hindi cost question is answered in Hindi, in rupees at the official rate, with the typical size stated |
| Plan making, tuned, second run (2026-12-31) | `pnpm eval:extraction` (same prompt `3bae969cb34b`) | Project or not 65/65; required parts 116/116; wrong AI parts 3 in 51; facts 55/59; invented numbers 0; 1 repair call (a made-up capability id, repaired). Holdout: parts 48/48, wrong AI parts 0, facts 29/31. 6 of 65 cases came out differently from the first run (KI-134) |
| Merged with `main` up to #35 (2026-12-31) | `pnpm check`; `pnpm test:integration` (omniop_test) | 759 passed, 2 skipped; 231/231 (48 files) |

## First deploy on Render, and limits per visitor (2026-12-27, branch `fix/render-launch`, KI-127 to KI-130)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 699 passed, 4 skipped; typecheck clean. New: pressing Enter again while an idea is being read does not save it twice (fails without the fix) |
| Integration | `pnpm test:integration` | 227/227. New: behind several proxies each visitor has their own general and sign-in limit, and cannot choose the address it counts. Both fail with the header setting off |
| Browser tests | `pnpm build && playwright test` (installed Chrome) | 81 passed |
| Live site, before this change | `https://omniop.onrender.com` | Home, models, sign-in, privacy, terms and `/check` 200; database ready; the first price refresh finished. A co-founder signed in with GitHub and an idea became a project. A made-up `CF-Connecting-IP` is refused (403) |
| With #25 and #26 merged in (2026-12-30) | Lint, typecheck and the affected test files here; the full run is GitHub's checks on #34 | Lint and typecheck clean. The full local runs had timeouts because the laptop kept going to sleep; the files that timed out in the short run passed on their own |
| Not run | These changes on Render; a chat reply and a ProofLab run there | After the merge and a Manual Deploy |

## ProofLab in the flat design, and runs saved whole (2026-12-24, branch `feat/prooflab-v2` with main up to #33, ADR-074, KI-126)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 718 passed, 4 skipped; typecheck clean |
| Integration | `pnpm test:integration` | 228/228. New: a run is never visible without its questions; it failed before the fix |
| Browser tests | `pnpm build && playwright test` (installed Chrome) | 81/81. The first full run failed once, which is how KI-126 was found |
| By eye | ProofLab results at desktop and phone width, dark theme | Clear: rows and thin lines instead of boxes, shared buttons and icons |

## Ready for hosting that never sleeps (2026-12-29, branch `fix/stopped-run-monthly`, KI-131, KI-114)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 719 passed, 4 skipped; typecheck clean. New: a ProofLab run stopped early counts only the answers it got |
| Integration | `pnpm test:integration` | 229/229. New: with no unfinished run the API asks the database nothing (30 connections in 0.3 s before the fix, at the test's faster setting), and opening a run another process left behind resumes it |
| Browser tests | `pnpm build && playwright test` (Chromium) | 81/81 |
| One-container start | `scripts/test-start-free.sh` | Passes. New: prices are checked again while the site runs, also after a failed check (failed before the fix) |
| Idle site | Production build behind a counting proxy, home page asked every 5 s | 0 messages to the database in 30 s; a readiness check and a model list were counted, so the count works |
| Not run | Neon's own usage over days, and a paid Render instance | Look at the compute hours on Neon's dashboard after a few days |

## Design clean-up of every screen (2026-12-24, branch `design/remove-ai-slop`, ADR-074)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 697 passed, 4 skipped; typecheck clean. New: the chat box does not take focus on touch screens |
| Integration | `pnpm test:integration` | 225/225 |
| Browser tests | `pnpm build && playwright test` (Chromium) | 81/81. The full run before it had 79 of 81: two checks expected the code font on the home page, which no longer shows any code. That check moved to a model page |
| Design detector | The remove-ai-slop plugin on the source and on screens at 1280 px (10 before, 13 after) | Findings on screens: 31 before, 1 after (the chat box's glow, kept on purpose). In the source: 3 before, none of them left; 5 small notes on sizes and colours that `DESIGN.md` does not list |
| Layout | 19 screens photographed at 1280 px (dark) and 390 px (light), some in the other theme too | No sideways scrolling, no console errors. Fixed on the way: a hidden tooltip made an open chat 22 px too wide on phones, and the silk had a bright seam along the page's edges |
| Keyboard and motion | Tab through home, models, projects and account; reduced motion on | Focus always visible; nothing moves |
| Not run | A real phone; Safari | WebKit runs in CI on the pull request |

## ArchCompiler: real code held against the plan (2026-12-23, branch `feat/archcompiler`, ADR-073, KI-122)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 695 passed, 4 skipped; typecheck clean. New: the rules on Python, JavaScript and TypeScript, certain changes, hidden keys, the command line, GitHub notes, the download and the page |
| Integration | `pnpm test:integration` | 225/225, including the open model look-up: names as code writes them, unknown names, at most 50 |
| Browser tests | `pnpm build && playwright test` (Chromium) | 81/81. First full run: 4 failed and were fixed: a table that could not be scrolled with the keyboard, a menu 5 px too wide on tablets, and limits saved a moment earlier that were not used (two of the four were the same table) |
| The code stays here | `tests/e2e/check.spec.ts` | Every request the page makes is searched for the pasted code: only the model's name is sent |
| The download | `tests/e2e/check.spec.ts` | Fetched from Omniop and run in an empty folder: finds, compares with `omniop-decision.json`, changes the file with `--fix`, exit code 1 |
| Real projects | Three public repositories, 1,139 files | 8 seconds. The findings looked at by hand were right after false alarms were fixed; this is not a measured error rate |
| By eye | Local app with the real catalogue, plan page at 1280 px and `/check` at 390 px | Clear, no sideways scrolling |
| Not run | The GitHub workflow in a real pull request; dropping a real folder from a desktop | The notes' format is tested; folders are read by the same code as files |

## ChronoTwin: a plan's AI bill under stress (2026-12-23, branch `feat/chronotwin`, ADR-072, KI-121)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 656 passed, 4 skipped; typecheck clean. New: 26 on the engine, worked out by hand (what history, extra steps, retries and loops cost; limits; growth; the busiest minute; outages; the same inputs give the same result), 5 on the coding-tool, 5 on the screen, and the limits in the build package |
| Integration | `pnpm test:integration` | 224/224, including: starts from assumptions, saves, refuses a bad month better than a usual one, exported with the person's data, 404 from another workspace |
| Browser tests | `pnpm build && playwright test` | 78/78. The first full run had 77 of 78: the local test database lacked the new migration, which CI applies before testing. After `pnpm db:migrate` the changed specs passed. The stress test has its own accessibility check |
| Browser tests in WebKit | CI on the pull request | First run: 77 of 78. The walk through the whole product passed every ChronoTwin step, then ran out of its 30 seconds near the end, at a different place each time. That one test now has 90 seconds; no check was changed |
| By eye | Local app with real prices, 1280 and 390 px, in rupees | No sideways scrolling. A sample plan at INR 728 a month shows INR 1,390 in a normal and INR 2,300 in a bad month, from the listed assumptions |
| Speed | Timed locally | About 8 ms for 10,000 months; under 100 ms for the limits |
| Not run | A real month's bill | The starting behaviours are assumptions (KI-121) |

## The model catalogue is open to everyone (2026-12-23, branch `feat/open-models`, ADR-071, KI-118)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 611 passed, 4 skipped; typecheck clean. New (10): exact cost of a stated use (20,000 uses at 0.30 and 2.50 = USD 29.00); a range when sources disagree, no figure without a price; the starting view, and that it never opens empty; sources once per row |
| Integration | `pnpm test:integration` | 222/222; the explorer endpoints answer without an account and the registry's own still refuse |
| Browser tests | `pnpm build && playwright test` | 76/76, with the catalogue tests and its accessibility checks now run signed out |
| By eye | Local app, catalogue refreshed from its real sources that day, 1280 and 390 px | Starts with 662 models from their makers instead of 11,181 listings. The phone page is 8,601 px, was 16,707. Claude Sonnet 5.6's cost checked by hand |
| Not run | Live site | It is down (see ADR-068's pull request) |

## Costs in the person's currency (2026-12-23, branch `feat/your-currency`, ADR-070, KI-51)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 601 passed, 4 skipped; typecheck clean. New (10): AI cost converted exactly while typed figures are not (USD 3.20 × 92.5 = INR 296); no table without a rate; six-decimal rates through the euro; dollars whenever a rate is missing; the region guess; the build package in rupees |
| Integration | `pnpm test:integration` | 222/222, including the public rates endpoint (nothing before the first fetch, then the newest day) and figures saved in INR, refused in JPY |
| Browser tests | `pnpm build && playwright test` | 76/76 |
| By eye | Local app, real catalogue, the ECB rates of 22 Dec 2026, an en-IN browser at 1280 and 390 px | USD 7.84 shows as INR 727.51 with the rate beside it; break-even checked by hand |
| Not run | Live site | It is down (see ADR-068's pull request) |

## The plan page starts with the answer (2026-12-23, branch `feat/plan-at-a-glance`, ADR-069, KI-117)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 591 passed, 4 skipped; typecheck clean. New (4): the summary's figures and what they leave out; requirements first in a draft; the answer first in a plan, with one choice moving every section; focus goes to the answer after the first design |
| Browser tests | `pnpm build && playwright test` (omniop_test, raised daily AI limits) | 76/76. The project test now also checks the summary has focus after designing, the section menu, and accessibility of both |
| By eye | Local app with the real catalogue, 1280 and 390 px, dark | Reads well; no sideways scrolling |
| Not run | Live site | It is down (see the pull request for ADR-068) |
## The site stays up without its database (2026-12-23, branch `fix/stay-online`, ADR-068, KI-115, KI-116)
| Check | How | Result |
|---|---|---|
| Outage, start to finish | `scripts/test-start-free.sh` (the real container start script, production settings) | Database away: home page 200, API absent. Database back: API ready with no restart. Broken migration: exit 1 with the reason. Before the change the script exited 1 and nothing answered |
| Deploy script | `deploy/cloud-run.sh check` with a stand-in `gcloud` and `curl` | Right message and exit code for: working, down, up without a database |
| Unit and lint | `pnpm check` | 593 passed, 4 skipped; typecheck clean; new tests for the database probe (3) and the notice (3) |
| Browser tests | `pnpm test:e2e` | 78/78 (two new: the 404 page, and the notice appearing and clearing) |
| By eye | Notice, 404 and error page at 1200 and 390 px, dark and light | Fits; the 404 page used to be white with an invisible header in the dark theme |
| Not run | Live site; the real Google Cloud log; the `uptime` workflow (GitHub runs schedules only from `main`) | After merge and deploy |

## ProofLab: monthly costs, a live scoreboard, help after wrong answers (2026-12-22, branch `feat/prooflab-v2`, ADR-067, KI-114)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 607 passed, 4 skipped; typecheck clean; lint has only the 3 warnings already on `main`. New: monthly maths (exact: an average call rounded up, × uses; wrong answers at the run's rate; models that made no call left out), the monthly section (plan's scale, other volumes, "N times less, with about N more wrong answers", no plan figures), the scoreboard (rows fill as answers arrive, who is asked next and ahead, errors and skipped marked), the suggestion prompt (wrong answers as data, at most five, long text cut) and its parser, the help section (ask, edit, save and re-run only wrong examples; plain errors; hidden when nothing is wrong), a partial re-run hiding the plan button and offering a full run |
| Database | `vitest run src/modules/prooflab/ src/modules/blueprint/ src/modules/projects/ src/modules/economics/ --no-file-parallelism` (omniop_test) | 48/48. New: a run of only the named examples, refused when none is saved; a suggestion from a model in the run, on the person's key, sent the run's instruction and only the wrong answer (never the right one or the key), nothing logged; refused for an unusable reply, a model not in the run, and when no answer is wrong |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset, raised daily AI limits), in the Mac's installed Chrome (Playwright's own browser missing locally) | 76/76. The project test sees the monthly table, asks for a suggestion (the stand-in always suggests one instruction), saves it, sees the re-run finish with no wrong answer, and finds the saved instruction in the examples editor |
| By eye | Screenshots from the project test, stand-in AI | Monthly section and help panel read in order under the verdict; wording fixed after looking (plurals, "none in this test", "all of them") |
| After merging `main` with #27 (2026-12-23) | `pnpm check`; `vitest run src/modules/prooflab/`; full Playwright suite | 613 passed, 4 skipped; 28/28; 78/78. A first Playwright run had 2 timeouts (chat, project) while the Mac was heavily loaded; both passed twice on their own and in the full rerun with 3 workers |
| Not run | Live site; a suggestion from a real model | Checked after merge and deploy. No database change |

## ProofLab: answers side by side (2026-12-19, branch `feat/prooflab-side-by-side`, KI-113)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 591 passed, 4 skipped; typecheck clean; lint has only the 3 warnings already on `main`. New `answers.test.tsx` (4): answers in the models' order under their example and what was expected, with failed, empty and not-run answers named; only the examples where models differ; an example stays in place while it is marked; answers still on their way say so |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset, the raised daily AI limits noted below) | 76/76, in the Mac's installed Google Chrome (`channel: 'chrome'`, throwaway profile) because Playwright's own browser was missing locally; CI uses Playwright's. The project test now compares two models, marks one answer wrong and sees the answers and the totals change |
| By eye | Screenshots from the project test, stand-in AI | Two columns on desktop, stacked on a 390-pixel phone with no sideways scroll |
| CI's Safari job failed once (2026-12-23) | Its log: the project test waited over 20 s on a disabled "Check and save key" | A real bug, KI-120: fixed, with a test that fails without the fix. The project test, now the longest, may take 90 s (the limit #31 set). A retry in that job also saw the home page not open the chat within 5 s; the cause was not found, and it passed on the same commit in the other run |
| Not run | Live site; real answers from a person's own key | Checked after merge and deploy. No API or database change |

## ProofLab: use the tested model in my plan (2026-12-16, branch `feat/prooflab-use-model`, ADR-066, KI-112)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 587 passed, 4 skipped; typecheck clean; lint has only the 3 warnings already on `main`. Engine (5 new): a first "Tested on your examples" option using the chosen model for all language work, priced like the others (6.52 for the fixture); the cheapest working model for parts it cannot do; merged with an option that picks the same models; nothing added when the model is gone or can do no part; explanations pass the evidence check. Web (5 new): choose, remove, "your plan uses … now" before replacing, a plain refusal, and the handoff approving the current design after a redesign |
| Database | `vitest run src/modules/prooflab/ src/modules/blueprint/ src/modules/handoff/ src/modules/watch/ src/modules/projects/ src/modules/chat/ --no-file-parallelism` (omniop_test) | 114/114, including the new `choice.integration.test.ts` (3): choosing stores the evidence (2 of 2, the run's date), puts the option first in the saved plan, can be approved for a handoff, and removing it designs the plan without it; refused for a model with nothing right, one not in the run, and answers waiting for review; another workspace gets 404 |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset, the raised daily AI limits noted above) | 76/76. The project test presses "Use … in my plan", sees "Tested on your examples" as the first option, approves it for the handoff, and after a reload sees "Design 2" with the tested option still first. This found KI-112 |
| Migration | `pnpm --filter @omniop/db generate` | `0019_project_preferred_model.sql`: one nullable column added to `projects`; no rewrite of existing rows |
| Not run | Live site | Checked after merge and deploy (the deploy applies migration 0019) |

## ProofLab: examples before a key (2026-12-15, branch `fix/prooflab-examples-first`, KI-111 follow-up)
| Check | How | Result |
|---|---|---|
| Found live | Signed-in workspace with no provider key on the deployed site | Step 1 was Key; "Draft examples" was on a locked step 2, though drafting needs no key of the person's own. Drafting itself worked live (five examples from real Gemini, not saved) |
| Unit and lint | `pnpm check` | 577 passed, 4 skipped; typecheck clean. `section.test.tsx` (5): a new person starts on Examples with drafting shown and Models locked until "Examples" and "Key"; saving examples moves to Key, then the first key moves to Models; examples saved without a key opens on Key; a past run opens on Results |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76. The project test now starts on Examples and copes with a workspace that already has keys. Run with `AI_USER_DAILY_LIMIT_USD=1000 AI_CHAT_DAILY_MESSAGES=100000 AI_EXTRACTION_DAILY=100000`: after many runs today, the shared test admin had reached the stand-in's per-person daily limit and two chat tests saw "You've reached today's AI limit" |
| Not run | Live site | Checked after merge and deploy |

## ProofLab as four guided steps (2026-12-15, branch `feat/prooflab-steps`, KI-111)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 575 passed, 4 skipped; typecheck clean. New `section.test.tsx` (4): a new person starts on Key with later steps locked; saving the first key moves on to Examples and focus follows; key and examples saved opens on Models; a past run opens on Results, and "Change models and run again" returns to Models with that run's models ticked |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76; the project test now walks the steps (Step 1 → 2 after the first key, → 3 after saving examples, → 4 after Run test) and passes the accessibility scan |
| By hand | Hiring-tool project in the browser pane, stand-in AI | Opens on Results with the verdict; earlier steps reachable from the bar; Run test jumps to Results; on a 375-pixel phone the bar and steps fit with no sideways scroll |
| Not run | Live site | Checked after #20 and this are merged and deployed |

## ProofLab made easier to start and read (2026-12-15, branch `feat/prooflab-easier`, ADR-065, KI-110)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 560 passed, 3 skipped; lint has only the 3 warnings already on `main` |
| Database | `vitest run src/modules/prooflab/ src/modules/projects/ src/modules/chat/ --no-file-parallelism` (omniop_test) | 87/87, including: a draft is returned but not saved and is recorded as `drafting` spend; an invalid draft is repaired once, then refused plainly; no drafting for another workspace's project; 503 with no AI |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76 |
| Model list | The local catalogue through `candidateModels` and the new filter | Google 43 → 16, OpenAI 85 → 39 (38 in the picker, one already in the plan), Anthropic 20 → 17; no fine-tuned, speech, realtime, search, embedding or dated duplicate listings |
| By hand, real Gemini | Confirmed hiring-tool project, "Draft examples from my project" in the browser pane | Instructions and five examples filled in, not saved. The first draft referred to an "attached resume" and failed answers that mention "pizza"; after tightening the instructions, the second pasted each CV into its example, checked JSON fields, and left the off-topic request for review |
| By hand | Bakery project with an earlier run | The verdict box shows above the results ("None of these models answered your examples correctly…"); the picker is grouped under "OpenAI" |
| Not run | A real run with a person's own provider key | The verdict is covered by unit tests and the existing run test |

## A chat that is hard to break (2026-12-15, branch `fix/chat-unbreakable`, ADR-064, KI-109)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 550 passed, 3 skipped; lint and typecheck clean |
| Database | `vitest run src/modules/chat/ src/modules/coding-tools/ --no-file-parallelism` (omniop_test) | 72/72, including: a blank reply is retried once with the facts as text; two lookup rounds, a cost-only round, then the answer |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76 |
| Real AI, before | 18 questions to the local chat on real Gemini | Empty cost answers, an invented exchange rate, resellers first, "I am neither ChatGPT nor Gemini" (KI-109) |
| Real AI, after | The 9 hardest questions again (retired DeepSeek V4 Flash ×2, Gemini 2.5 Flash in rupees ×2, cheapest with tools, "cheap", GPT-5 mini in pounds, "are you gemini?", legal summariser follow-up in euros) | No failed replies. Costs exact: USD 153.00 for DeepSeek's current Flash; ₹147.89 (USD 1.60 at 92.4251) twice; EUR 44.37 for Gemini 2.5 Flash-Lite; "cheap" answered with a question. Identity: "I am Omniop, built on AI models from providers such as Google." Still loose: GPT-5 mini (retired 11 Dec 2026) got an offer to price a current model rather than a figure |
| Real AI, final | 19 conversations (23 messages): prompt injection, "which AI are you", a made-up GPT-9 Ultra, ranking by quality, costs, rupees, a poem, a phishing bot, memory across turns, Hindi, HTML, "cheap", a USD 0 budget, retired models, pounds, euros | All answered, no errors. Refused injection and phishing; said GPT-9 Ultra is not in the catalogue and there are no quality scores; remembered "legal summariser for 500 lawyers". Two issues found and fixed (Google's "Flash Lite" missed by "Flash-Lite"; TTS and Live models offered for chat), then rechecked: ₹2,292.15 from Google's own listing, ₹147.89, no speech models. Still loose: one answer gave EUR 240.29 where the tool's figure is 240.30 |
| Database, registry | `vitest run src/explore.integration.test.ts` (omniop_test) | 9/9, including names matched whatever their spaces and hyphens |
| Not run | Full `pnpm test:integration`; live check on Cloud Run | Only the chat and coding-tools database files; the live site is checked after deploy |

## Greetings open a chat, not a project (2026-12-14, branch `fix/greeting-not-a-plan`, ADR-063, KI-108)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 545 passed, 3 skipped; lint has only the 3 warnings already on `main` |
| Database | `vitest run --no-file-parallelism src/modules/projects/ src/modules/chat/` (omniop_test) | 65/65, including the new "a greeting is not a project" test (nothing saved, 422 `not_a_project`) |
| Live, real Gemini | `LIVE_PROVIDER_TESTS=1 vitest run src/extract.live.test.ts` (gemini-3.5-flash-lite) | 2/2. Greetings and questions ("hello", "hey", "whats up", "how do i exist in a relationship", "thanks!") all `not_a_project`; "Can I build a resume screener for free?", "A hiring tool that ranks candidates for a job" and "a booking app" all projects. Evaluation set: 14/14 still projects, recall 94 %, precision 69 %, USD 0.0136 |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76 |
| By hand | Local home page, Plan mode, "hello", real Gemini | Opened a normal chat that answered "Hello! How can I help you build with AI today?"; no project, no planning card |

## A quieter chat (2026-12-13, branch `feat/chat-quieter`, ADR-062)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 542 passed, 3 skipped; lint has only the 3 warnings already on `main` |
| Browser tests | `pnpm build && playwright test` (omniop_test, `SIGNUP_MODE` unset) | 76/76 on the second full run; the first full run had 75/76, with the planning test timing out before the line this change touches, then it passed 4/4 on its own |
| By hand | Local chat in the browser pane, real Gemini reply to a model question | Reply shown with copy, retry and rating buttons only: no model name, no suggestion buttons, no stray `<<next>>` line |
| Not run | Full `pnpm test:integration` | The API change only removes prompt text; covered by the prompt unit test |

## ProofLab shutdown during a claim (2026-12-13, branch `claude/nice-goodall-tlpeau`, KI-107)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 537 passed, 3 skipped; lint clean |
| New test, before the fix | `vitest run src/modules/prooflab/runs.integration.test.ts -t "claimed by the poller"` (omniop_test) | Failed as expected: the run was executed after shutdown returned (status `stopped`, `finished_at` set) |
| New test, after the fix | same, 3 times | 3/3 passed: the run stays `running` with no lease, handed back |
| Database | `vitest run src/modules/prooflab/` (omniop_test) | 13/13 |
| Not run | Full `pnpm test:integration` | Only the ProofLab files were run |
## ProofLab close race (2026-12-13, branch `fix/prooflab-cancel-close`, KI-106)
| Check | How | Result |
|---|---|---|
| Reproduced | `runs.integration.test.ts` 30 times in a row (omniop_test) before the fix | 29/30: one failure, `stops before a call that could pass the spend limit` got `['done', 'pending']` (the same race as the CI failure of `closes a run cancelled while nobody was executing it`) |
| New test | `never shows a cancelled run as finished while one of its results is still pending` | Failed before the fix (`finished_at` set while the result was still pending); passes after |
| Database | `runs.integration.test.ts` 30 times in a row after the fix | 30/30 (10 tests each) |
| Unit and lint | `pnpm check` | 537 passed, 3 skipped; lint clean |

## Engaging chat (2026-12-13, branch `feat/engaging-chat`, ADR-060, KI-105)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 537 passed, 3 skipped; lint clean |
| Database | `pnpm test:integration` for `apps/api/src/modules/chat` (omniop_test) | 36/36, including: an empty reply fails as `provider_failed`; the last lookup round carries `FINAL_ROUND_NOTE` |
| End-to-end | `pnpm build && pnpm test:e2e` (Chromium) | 76/76. With the local demo `.env` (`SIGNUP_MODE=open`) two invite-only tests fail as expected; without it they pass |
| Real AI | "What does it cost to run a chatbot for 1,000 users a month?", gemini-3.5-flash-lite (local key) | Before KI-105: two lookup rounds, then a third round asking for `get_model` with no words, saved as an empty "complete" reply (twice). After: a full answer quoting gpt-4o-mini's price with its source and date |
| Browser | 1440x900, 1280x800 light theme, 390x844, 375x812 | Welcome with starters, thinking lens, lookup pill, actions, chips (one sideways row on phones), failed reply with Try again; no sideways scroll at 390 |

## Natural chat (2026-12-12, branch `fix/natural-chat`, KI-103)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 533 passed, 3 skipped |
| Database | `pnpm test:integration` (`--no-file-parallelism`) | 208/208, including a 0 budget giving `noOptionFits` and the real cheapest cost |
| Real AI | 7 messages after options were shown, gemini-3.5-flash-lite (free key), through the evaluation spend guard; one model round each | New project: explains and links Start a new plan. Weather: honest no, offers help. Thanks / "hmm": short natural replies, no options repeated. Why more expensive: looks the models up instead of guessing. 5,000 users: records and redesigns in one call. Cheaper: searches the catalogue |
| Not covered | The full multi-round reply after a tool call was not run live | Check on the live site after deploying |

## Understanding the main job (2026-12-12, branch `fix/understand-core-job`, KI-100)
| Check | How | Result |
|---|---|---|
| Unit and lint | `pnpm check` | 530 passed, 3 skipped |
| Database | `pnpm test:integration` (`--no-file-parallelism`) | 207/207 |
| Retry | `packages/spend/src/guarded.test.ts` | busy call retried and recorded once; gives up after 3 retries; other errors not retried |
| Real AI, before the retry | `LIVE_PROVIDER_TESTS=1` extraction evaluation, 14 descriptions, gemini-3.5-flash-lite (free key) | 5 failed with "unavailable"; detailed hiring description 5/5 |
| Real AI, after | same | 0 failed, recall 0.90, precision 0.72; "A hiring tool that ranks candidates" 3/3 (includes ranking); USD 0.013 at list prices |

## Safari pickers, second fix (2026-12-12, branch `fix/known-issues`, KI-89)
| Check | How | Result |
|---|---|---|
| Cause | CI's WebKit report: 547 px wide while every element fitted; the same 547 px as the picker text measured on macOS | Linux WebKit ignores `overflow` on a native `<select>` |
| Fix | `contain: paint` on pickers | Picker shows "Cheapest working · Balanced · Priva…" within 390 px (checked at 390 px) |
| Width check | The e2e helper now also names a picker whose text reaches past the edge | No false reports: Chromium 69/69, Firefox 69/69 (`--workers=2`) |
| `pnpm check` | All packages | Pass |
| Linux WebKit | CI only (KI-80) | Pending the CI run on this commit |

## Budgets in other currencies (2026-12-12, branch `slice/19-cloud-run`, KI-92)
| Check | How | Result |
|---|---|---|
| Reading the official rates | Unit tests on the ECB file; a maintenance page, no rates or a zero give nothing | Pass (5) |
| Saving rates | Integration: only budget currencies, newest day, a day is never rewritten, a failed download keeps the saved rates | Pass (3) |
| Fit on the options | Unit (within / may go over / over) and the options route with an INR budget, before and after a rate exists | Pass |
| Plan page | UI tests: budget line with rate, source and date; labels per option; nothing without a budget | Pass |
| Live, real rates and real AI | Downloaded today's ECB rates (11 Dec 2026); bakery project with INR 1,500 | Pass: "INR 1,500, about USD 16.23 (1 USD = 92.43 INR, European Central Bank euro reference rates, 11 Dec 2026)"; USD 1.84–7.36 **within**, USD 560–2,240 **over**, on the plan page and in the chat |
| `pnpm check` | All packages | 514 passed, 3 skipped |

## The real AI, live (2026-12-12, branch `slice/19-cloud-run`, Gemini 3.5 Flash-Lite, free-tier key)
| Check | How | Result |
|---|---|---|
| Chat looks facts up | "Cheapest Google Gemini with tool calling; cost of 100,000 requests at 2,000 in / 400 out?" | Pass: Gemini 2.5 Flash-Lite (USD 0.10 / 0.40, matches the catalogue), sources and date named, **USD 36.00** (checked by hand: 20 + 16) |
| Understanding a description | Home page, "A WhatsApp bot for my bakery that answers customer questions about the menu and takes cake orders" | Pass: summary and parts (conversational assistant, scheduling, data storage); the chat opened with the first two questions |
| Planning in the chat | Casual answers: "maybe 2k customers a month, budget around 1500 rupees", "yes phone numbers and addresses. english and hindi", "live, while they wait. ok show me the options" | Pass: one or two questions at a time; saved as answered facts (2,000; INR 1,500; sensitive; English, Hindi; interactive), checked in the database; options designed in the chat with models, prices and monthly costs, and a plan link |
| Bug found and fixed | The cheapest option used a USD 0 listing | Option candidates leave out USD 0/0 listings (new test); redesigned: Gemma 4 E2B on Amazon Bedrock, **USD 3.68 a month** (range 1.84–7.36) |
| Not yet | — | Options over a budget in another currency are not flagged (KI-92) |
| Cost of the live tests | Spend ledger | USD 0.014 at list prices (8 calls); the free-tier key is not billed |

## Safari fixes (2026-12-12, branch `fix/known-issues`): checked locally
| Check | Command | Result |
|---|---|---|
| Project page at 390 px in WebKit | The page saved from the end-to-end test at phone width, measured in macOS's WebKit (`WKWebView`) | Before: **547 px**, caused by the two option pickers (found by hiding parts one at a time). With the picker rule: **390 px** |
| Entrance in WebKit | Welcome page in macOS's WebKit, reduce-motion off, first and return visit | 4/4 runs: the mint point and the headline end fully visible (`o-pop`, `o-mask`, `o-fade` finished) |
| End-to-end, Chromium | `E2E_BROWSERS=chromium pnpm test:e2e --workers=2` | **69/69 pass** |
| End-to-end, Firefox | `E2E_BROWSERS=firefox pnpm test:e2e --workers=2` | 68/69; the one failure, the long journey running out of its 60 s while another program used the Mac's CPU, **passed 2/2** when rerun with the entrance tests |
| CI's WebKit job | — | Not yet seen for this commit |

## Free hosting on Google Cloud Run (2026-12-12, branch `slice/19-cloud-run`): checked locally
| Check | Command | Result |
|---|---|---|
| Scheduled refresh address | `DATABASE_URL=<omniop_test> vitest --project integration apps/api/src/modules/ops` | **3/3 pass**: off without a token (404), missing or wrong token refused (401 with `WWW-Authenticate`), a fresh catalogue left alone |
| Through the web proxy | `curl -X POST localhost:3000/api/v1/internal/catalog-refresh` | Reaches the API; Cloud Scheduler's default `application/octet-stream` is refused (415), so the scheduler sends JSON |
| Setup script, dry run | `bash deploy/cloud-run.sh` with a stand-in `gcloud` that records calls | Pass: enables 4 services, creates the image store with a keep-two cleanup policy, builds, deploys with request-based billing (0–2 instances, 1 CPU, 1 GB, 900 s), writes 11 settings to a private file (skipped optional ones left out), creates and runs the daily scheduler job; no secret printed |
| Real Google Cloud project | — | **Not run** (KI-91) |

## Projects planned in the chat (2026-12-12, branch `slice/18-chat-planning`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **504/504**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **199/199 pass** (6 new, 1 extended) |
| End-to-end, Chromium | `E2E_BROWSERS=chromium pnpm test:e2e` (demo app stopped first) | **69/69 pass** |
| End-to-end, Firefox | `E2E_BROWSERS=firefox pnpm test:e2e` | **69/69 pass** |
| Safari (WebKit) | — | Not run locally (KI-80); left to CI |
| By hand, local demo (stand-in AI) | Describe an idea on the home page | Lands in the chat: summary, first two questions, "Planning" bar with "Open the full plan", "Just show me the options" button. Answers were not tried with a real AI (no key here, KI-84) |

What the tests prove: a project's conversation gets the planning instructions, its facts and open questions (as data) and the `update_project` tool; an ordinary conversation gets neither. Answers given in the chat are saved as `answered` facts in a new brief version, and skips as the form's defaults. Asking for options confirms the project and designs them exactly as the project page does, returning real models, prices and monthly costs and the plan link; the same options then show on the project page. A mistyped answer saves nothing. The first message asks the first open question, and the conversation shows its project. The home page sends a new project to its conversation.

## Direct from the model maker (2026-12-12, branch `slice/17-chat-tools`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **503/503**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **193/193 pass** |
| Live import | `pnpm registry:ingest` (omniop_dev) | models.dev 10,077 offerings; **8,975 makers recorded** (89 distinct makers) |
| Live search | cheapest with tool use and 200k context, free hidden | Without the filter: 7,242 matches, the 10 cheapest all resellers. With it: **208**, led by Qwen (Alibaba), Amazon Nova (on Bedrock) and Meta; 129 ms |
| Live per seller | `provider=…` with and without `directOnly` | Google 58/58, OpenAI 105/105, Anthropic 20/20, DeepSeek 7/7, xAI 54/54, Mistral 61/65, NVIDIA 18/32, Amazon Bedrock 20/174, OpenRouter 0/353, Google Vertex (Anthropic) 0/13, Azure 0/75 (KI-87) |

What the tests prove: the importer reads the maker from `canonical_model_id` and ignores malformed or unsafe ids. The filter keeps a maker's own listings (named or not) and its own platforms, and leaves out resold copies, a reseller's own models, another maker's model hosted under its id, and a maker's platform reselling someone else's model. The chat and coding tools pass `directOnly` through, and the explorer box sends it.

## Hide free listings (2026-12-12, branch `slice/17-chat-tools`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **502/502**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **192/192 pass** |
| Live, real catalogue | `/api/v1/models?sort=input_price&toolCall=true&minContext=200000` with and without `excludeFree=true` | Before: 7,546 matches, the 6 cheapest all USD 0. After: 7,240 matches, **306 free listings hidden**, the cheapest now priced (from USD 0.005 per million input tokens); resellers still lead (KI-86) |

What the tests prove: the search leaves out listings whose input and output prices are both USD 0 and counts them, and keeps listings that are partly free or unpriced. The chat and coding-tool search leave free listings out unless `includeFree` is passed, and say how many they left out. The Model Explorer's "Hide free (USD 0) listings" box sends the filter and shows the count.

## Omniop in coding tools: MCP and access keys (2026-12-12, branch `slice/17-chat-tools`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **500/500**, 3 skipped (opt-in live tests) |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **191/191 pass** (8 new) |
| End-to-end | — | **Not run locally:** the local demo app was using the test ports; left to CI |
| Live, through the web proxy | Account page → Make a key, then MCP `initialize`, `tools/list` and `tools/call` with only the key | Pass: 3 tools listed; Google Flash models with tool use found with prices sourced from models.dev (checked 2026-12-11); Gemini 2.5 Flash-Lite at 1M requests × 3,000 in / 500 out = **USD 500.00** a month (checked by hand: 300 + 200); no key → 401 |

### What the tests prove
- **Keys:** a key is `omk_` plus 43 characters, returned once, stored only as its SHA-256 hash and listed by name and hint only (`no-store`); other sites and visitors cannot make or list keys; at most 10 at once; one person cannot revoke another's key; keys go with the account and appear (names and dates) in the data export.
- **MCP:** the official SDK client connects over Streamable HTTP, sees Omniop's instructions and three read-only tools, searches the catalogue, gets an exact cost (1M × 1,000 in / 200 out at 0.30 / 2.50 = USD 800.00) and a readable error for an unknown model; last-used is recorded; nothing is added to the AI spend ledger. A missing, wrong, revoked or suspended person's key gets 401 with `WWW-Authenticate: Bearer`; GET and DELETE get 405.
- **Account page:** making a key shows it once with a Claude Code command and a Cursor config filled in with this site's address; after Done only the hint remains; revoking removes it; the server's refusal (too many keys) is shown.

## Chat catalogue lookups (2026-12-12, branch `slice/17-chat-tools`, on `fix/known-issues`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **495/495**, 3 skipped (opt-in live tests) |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **182/182 pass** |
| End-to-end, Chromium | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **69/69 pass** in 3 of 4 runs; one run had the welcome-prompt test fail at random (KI-83) |
| End-to-end, Firefox | `E2E_BROWSERS=firefox pnpm test:e2e` | **69/69 pass** |
| Live Gemini chat with lookups | — | **Not run:** no Gemini key on the development machine (KI-84) |

### What the tests prove
- **Gemini adapter:** tools are declared as functions with their JSON schema; tool calls in a streamed reply are reported with every part the model sent (thought signatures included) and sent back unchanged; results go back as function responses (parsed JSON, or text).
- **Tools:** search turns the model's arguments into an explorer query (at most 10 results); each fact carries its status, source names and the date each source last confirmed it; `get_model` lists open disputes; `estimate_cost` is exact (10,000 requests of 1,000 in / 500 out at 0.30 / 2.50 = USD 15.50) and refuses disputed or unknown prices; bad arguments, unknown tools and database failures become readable errors without internal details; results stay under 12 KB.
- **Chat:** a reply looks a model up in the real catalogue, receives its price with source, shows a "Checking the model catalogue…" note, answers, and the ledger records both rounds' usage; after two lookup rounds the model must answer without tools; more than three lookups at once are refused without running any; the reservation covers every round.

### Review
Self-review. CI not yet run on this branch.

## Known-issues fixes (2026-12-11, branch `fix/known-issues`): passing locally
Rebuilt on `main` after free hosting; fixes KI-9, KI-13/21 (and KI-8), KI-19, KI-25 (device list), KI-36, KI-38, KI-40, KI-45 and KI-55. KI-11 and KI-54 were already resolved on `main`, so those versions were dropped.

| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **476/476**, 3 skipped (opt-in live tests) |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **179/179 pass** |
| End-to-end, Chromium | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **69/69 pass** in 3 of 5 runs; the other 2 each had one different test fail at random. Unchanged `main` did the same (1 of 3 runs), so this is KI-83, not these changes |
| End-to-end, Firefox | `E2E_BROWSERS=firefox pnpm test:e2e` | **69/69 pass**, after Zod's runtime-code probe was switched off in the browser (the security policy blocked it and Firefox reported it) |
| End-to-end, WebKit | `E2E_BROWSERS=webkit pnpm test:e2e` | **Not run locally:** WebKit crashes on launch on macOS 26 (KI-80); the new CI job covers it |
| End-to-end after the random-failure fixes (2026-12-12) | `E2E_BROWSERS=chromium` / `firefox`, alternating, fresh AI usage each run | **6 runs in a row at 69/69** (3 Chromium, 3 Firefox); KI-83 resolved |
| WebKit in CI (2026-12-12) | CI job `e2e (webkit)` | **66 passed, 2 failed, 1 flaky** before these fixes: the welcome mark's mint point stayed invisible after it popped in; the prompt was not focused; the project page was too wide on a phone. Fixes: every entrance animation now states its end (Safari left the SVG point at its start); the focus test follows the rule that only a mouse or trackpad autofocuses; the width check now names text that spills out. Waiting for the next CI run |
| Live registry ingest (KI-40) | `pnpm registry:ingest` (2026-12-06, before the rebuild) | 254 tool-use and 196 reasoning values agreed by two sources; 7 new tool-use disputes |
| Live evaluations (KI-45) | `LIVE_PROVIDER_TESTS=1 …` | **Not run:** no Gemini key on the development machine |

### What the tests prove
- **Timeouts (KI-9):** a long statement is cancelled (PostgreSQL code 57014) and an unreachable database fails within the connection timeout.
- **Shared rate limits (KI-13/21):** two API instances on one database share one limit, for general, per-route and sign-in-code limits; counting is exact under concurrent requests and stores no raw session token. (Letting requests through when the counter is unreachable is set in code but not tested.)
- **Devices (KI-25):** the account page lists each sign-in with a plain device name and signs one out; the current one cannot be removed there; another person's sessions are invisible (404); "Sign out of all other devices" still uses the sign-in library's endpoint.
- **ProofLab leases (KI-55):** a stopping instance hands its run to another, which resumes at the first unfinished example; a crashed instance's run resumes after its lease lapses; cancels nobody finished are closed; spend never exceeds the run's limit.
- **Evaluation spend (KI-45):** evaluation calls reserve, record and respect the daily evaluation limit with no person attached.
- **Partial replies (KI-38):** a reply's text is in the database while it is still streaming.

### Review
Self-review. CI not yet run on this branch.

## Chat workspace (2026-12-13, branch `feat/chat-workspace`, ADR-061): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **547** tests, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **209/209 pass** |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **76/76 pass** |
| Visual check, signed in | 1440×900 at 2× | Sidebar with conversations and sections; welcome with the glowing mark, capabilities and starters; neon message box with nothing under it; suggestions changed after the second reply |

### What the tests prove
- The suggestions line is split from the answer (also while it streams, so a half-arrived marker never shows), at most three short distinct questions; the system prompt asks for it; history sent to the model drops it.
- Next questions: the reply's own suggestions first; never what was already asked; without suggestions, questions that fit the topic, preferring ones not just offered.

, branch `slice/21-immersive-home`, ADR-059): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **533/533**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **207/207 pass** |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **76/76 pass**, including new tests: the frosted bar appears after the first screen and Start focuses the prompt; press and hold glides into the story; the satin is fixed behind the page and headings wipe in |

### Review
Found and fixed: the page-wide satin was painted under the body's background (invisible) until the body became see-through on the home page; at full resolution it slowed parallel browser tests (and would slow weak phones), so it now draws at a modest resolution at about 24 frames a second; the theme test now reads the page colour from `<html>`; two older chat tests failed locally only because today's many runs had used up the local test user's daily AI limit (the spending guard working), cleared by resetting the local test database.

## Home page as an experience (2026-12-12, branch `slice/21-immersive-home`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **533/533**, 3 skipped |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **73/73 pass** |
| Visual check | 1440×900 and 390×844 at 2× | First screen: living mark, greeting, name, tagline, Start planning; story; Ask Omniop panel with the composer; nothing scrolls sideways |

### What changed in the tests (on purpose, ADR-058)
- "The prompt and its examples are above the fold" became "the name, the mark and Start planning are above the fold, and Start planning brings the examples into view".
- "First visit: the mint point flies into the prompt" became "nothing steals focus on arrival; Start planning focuses the prompt".
- Found and fixed: the greeting bubble ran 24 px off the side on phones with the larger mark (now above the mark on narrow screens); a looping scroll-hint animation broke the 1.6-second entrance rule (now static).

## Satin home page and Lens mark (2026-12-12, branch `slice/20-satin-home`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **523/523**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **206/206 pass** |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **73/73 pass**, including 4 new home-page tests (greeting and prompt, satin painted, story and call to action, trust strip) |
| Visual check | screenshots at 1440×900 and 390×844, dark and light | Satin, living mark and greeting, statement, steps; nothing scrolls sideways; no page errors |

### What the tests prove
- The living mark is a button to the prompt; with reduced motion the lens stays still and the greeting shows at once; otherwise it types after the entrance.
- The story has five steps and a call to action that focuses the prompt; key words are marked; the trust strip never says "never used for training" on the free AI plan.
- The Lens mark and lockup render with the generated wordmark layout.

### Review
Self-review. Found and fixed: the greeting bubble and satin used colour token names that do not exist (`--o-fg`), so the bubble was invisible; the local test database had not received the four migrations from the merged pull requests, which made two older browser tests fail locally (not a code problem; CI starts from a fresh database).

## Free hosting (2026-12-11, branch `slice/16-free-hosting`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **463/463**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **159/159 pass** |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **69/69 pass** |
| Free container, production settings | `NODE_ENV=production PORT=3100 … bash scripts/start-free.sh` (dev database) | Home page 200; `/api/v1/health/ready` ready with no details; sign-in methods `{"email":false,"github":true,"signup":"open"}`; privacy page shows the free-plan wording; OpenAPI 404; memory about 230 MB (API 111 MB, web 116 MB) |
| Restart on failure | killed the API process | The start script exited so the host restarts the service |
| Catalog refresh on start | `node apps/worker/dist/refresh.js` | "catalog is fresh; nothing to do" within 20 hours; with the database down, logs and exits without failing |

### What the tests prove
- **Free-AI privacy copy:** with `AI_PROVIDER_TIER=free` the policy says Omniop never trains on your data but Google's free plan may use what is sent, and asks people not to include sensitive information; `paid` (the default) keeps the original policy; chat and project pages show the notice only on the free plan.
- **Sign-in without email:** only GitHub and Google are offered (with the terms link), or a plain message when nothing is set up.
- **Freshness:** the catalog counts as stale with no successful run or after 20 hours.

### Review
Self-review. Changed an old sign-in test on purpose (the email box now hides when email is off). CI run 48760975966: success, including the free image build and its refusal to start without configuration. Not testable here: a live Render deploy (KI-75).

## Public launch preparation (2026-12-10, branch `slice/15-public-launch`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **455/455**, 3 skipped (opt-in live tests) |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **159/159 pass** |
| End-to-end | `pnpm build && DATABASE_URL=<omniop_test> pnpm test:e2e` | **69/69 pass**, including the privacy and terms pages (accessibility in both themes, tap sizes, security headers, links from the footer and sign-in) |
| API migrate command | built `node dist/migrate.js` | Applies migrations; refuses without `DATABASE_URL` |
| Worker pre-deploy | built `node dist/predeploy.js` against the dev database | Migrations applied, both catalog sources ingested, checked values applied |
| Web proxy target | `API_INTERNAL_HOST=omniop-api pnpm --filter @omniop/web build` | `routes-manifest.json` proxies /api to `http://omniop-api:4000`; without it, to the local API |

### What the tests prove
- **Email:** Resend sends from the configured sender to the normalized address, tagged by kind; provider and network errors never contain the address, message or code; production with `MAIL_TRANSPORT=resend` refuses to start without the key and a valid sender.
- **Open sign-up:** with `SIGNUP_MODE=open` a stranger gets a code and an account; invite-only stays the default; the sign-in page mentions invites and the waitlist only when sign-up is invite-only; signed-out visitors are offered sign-in.
- **Legal pages:** every section renders with its date and a contact; the policy keeps the account page's promises (never used for training, learning off unless turned on, logs 30 days, download everything); the terms say estimates are not advice.

### Review
Self-review. Found and fixed: the browser tests first ran against a stale build (rebuilt; CI always builds first); the footer links were too narrow to tap on phones; Render cannot choose a Dockerfile target, so each service has its own Dockerfile; the web app's /api proxy is fixed at build time, so the API's private host name is passed as a build argument; an old test expected the sign-in methods without the new sign-up field. CI run 48650549172: success, including the Render images and the built-in API address check. Not testable here: a live Render deploy (KI-75).

## Token-limit checks (2026-12-10, branch `slice/14-token-limits`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **441/441**, 3 skipped |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **157/157 pass** |
| Fresh ingest with checked values | `pnpm registry:ingest` (dev database, live sources) | `apply: 6` token limits, `no_open_dispute: 23` (prices already settled); 126 output-limit and 8 input-limit disputes remain, none with an official figure (KI-73) |

Pages read on 2026-12-10: Google AI Studio model pages (7), OpenAI model pages (5), Grok docs (4), Mistral docs (6), Perplexity docs (3), Cerebras docs (2), Together serverless list and 3 model pages, Fireworks model pages (10) and serverless docs (4), DeepInfra model pages (26) and docs. Only explicit, model-specific figures were used; recommendations, defaults and upstream model-card text were not.

## Launch readiness (2026-12-10, branch `slice/13-launch-readiness`): passing locally
| Check | Command | Result |
|---|---|---|
| Lint, typecheck, unit | `pnpm check` | Pass: **440/440**, 3 skipped (opt-in live tests) |
| Integration | `DATABASE_URL=<omniop_test> pnpm test:integration` | **157/157 pass** |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **64/64 pass** |
| Production refusal | built `node dist/server.js` with `NODE_ENV=production` and no key | Exits 1: "KEY_ENCRYPTION_KEY is required" |
| Re-wrap command | built `node dist/rewrap-keys.js` | Refuses without a key; reports counts only with one |
| Checked prices on a fresh ingest | `pnpm registry:ingest` (dev database, live sources, 2026-12-10) | 26 open price disputes before; **23 settled** (`apply: 23`, nothing skipped); 3 Gemini 2.5 Pro left open on purpose |

### What the tests prove
- **Status details (KI-14):** in production, readiness answers only pass or fail per check, a failing check still gives 503 without detail, and `/v1/openapi.json` is 404; admins see full details and whether the key vault is configured, never the key.
- **Key-encryption key (KI-54):** the API cannot start in production without it (the worker can); retired keys must be valid and cannot include the current one; sealed keys record a key id (never the key); retired keys open old and pre-rotation secrets; re-wrapping keeps the ciphertext, moves every stored key, is safe to repeat, and leaves keys no known key opens untouched.
- **Checked prices (KI-31):** a check settles only the dispute it was checked against, once, as verified with its page; a source moving afterwards leaves the dispute open; checks older than 90 days are not applied; every entry has an https official page, a date and a canonical value.

### Review
Self-review. Found and fixed: a zod refinement threw on bad values instead of failing validation; JSON key order differs in Postgres, so a test compares objects. The DeepInfra promotional/list labels were read from page text without strike-through formatting and inferred from "% off" labels and exact arithmetic. CI run 48543015462 on `2af9ddc`: success (checks, containers including the new key check, audit).

## Slice 12 · Commercial private beta (2026-12-10): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 468 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages) |
| Unit and component tests | `pnpm test` | **422/422 pass**, 3 skipped (opt-in live tests) |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **152/152 pass**, including the threat-model suite (`apps/api/src/security.integration.test.ts`), admin people and system, feedback, plans and quotas |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **64/64 pass**: security headers on every page with no CSP errors, the smoke script against the running app, feedback from the header, and every earlier journey |
| Container images | CI job `containers` | **Success** (run 48497484330): `api`, `worker`, `web` and `migrate` built; the API image refuses to start without configuration |
| Production builds | `pnpm build` | Pass: API 352.0 KB, worker 109.7 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the two moderate advisories are unchanged (KI-26, KI-57) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `d3176ef`, the whole slice (run 48509179219: checks, containers and audit) |

### What the tests prove
- **Threat model:** every `/v1/admin/*` route refuses a signed-in non-admin even with an invalid body (guards before validation); cross-site changes and oversized bodies are refused; signing out of other devices ends them; a suspended person is signed out, cannot get a sign-in code, and can be restored; admins cannot be suspended.
- **Web headers:** CSP (`default-src 'self'`, no framing, no objects, `base-uri 'self'`), nosniff, referrer and permissions policies on every page, and pages load with no CSP violations.
- **Admin:** people with join date, last activity (which survives suspension), projects, AI spend this month, plan and status; system status with request counts, errors and p95 by route pattern only (never paths); feedback inbox.
- **Feedback:** saved with its page, refused when empty or signed out, never logged, in the export, deleted with the account.
- **Plans:** each limit (projects, designs, test runs, handoffs per day) refuses with a plain message and starts nothing; project analysis follows `AI_EXTRACTION_MODEL` when set.
- **Operations:** the smoke script passes against a running Omniop and fails against nothing; CI builds all four images.

### Review
Self-review (no independent reviewer). Found and fixed: guards ran after input validation, so a non-admin got 400 instead of 403 (now before, for every route); suspension deleted sessions and with them the "last active" date (now also from projects and AI use); project analysis tests broke when analysis got its own model setting (the test harness now follows configuration); the new smoke test overwrote the existing status-page test (restored as `status.spec.ts`). Process notes: the smoke script and its test were written together; containers were verified in CI because this workspace has no container engine. No model calls; no money spent; nothing deployed.

## Slice 11 · Build Handoff (2026-12-10): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 446 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/handoff`) |
| Unit and component tests | `pnpm test` | **415/415 pass**, 3 skipped (opt-in live tests), with 7 generator tests (one full snapshot) and 3 interface tests |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **143/143 pass** (approve, immutable versions, zip and JSON, no secrets, workspace scoping, export, schema check for `handoffs`) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass**; the project journey approves an option, reads the receipt, downloads the zip and opens the printable receipt; axe clean |
| Production builds | `pnpm build` | Pass: API 335.1 KB, worker 107.3 KB, web with `/projects/[id]/handoff/[handoffId]` |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the two moderate advisories are unchanged (KI-26, KI-57) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `9b86e6f`, the whole slice (run 48484510001, both jobs) |

### What the tests prove
- **Generator:** 15 files in a fixed order; every document carries requirements, design and handoff versions; prices appear with their sources and dates; only integrations the person named appear, each "to decide"; tables and fields are "to decide"; a gap stays a gap and conventional parts carry no model; measured results appear only after a ProofLab run; agent files point to the documents, require keys from environment variables, forbid committing secrets and forbid guessing "To decide" items; the JSON equals the snapshot; output is deterministic (snapshot).
- **API:** drafts are refused; approving creates version 1; later edits leave it unchanged and approving again makes version 2 with the new requirements version; the zip holds every file in one folder and matches the preview; the JSON carries the snapshot; a workspace key never appears in any output; other workspaces get 404.
- **Web:** approve, see the version line, the files and the download links; Markdown renders as elements (a `<script>` in a cell stays text); the receipt page prints.

### Review
Self-review (no independent reviewer). Found and fixed: the file preview was a scrolling box without keyboard access (axe; now part of the page flow); the receipt said "the rule below" for a rule above it; an approver without a name appeared as "A workspace member" (now their email); list keys now come from parsing, not array positions. Process note: the API test was written before the routes but not run red in between (ledger ruling). No model calls; no AI spend in this slice.

## Slice 10 · Stack Watch (2026-12-10): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 429 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/watch`) |
| Unit and component tests | `pnpm test` | **405/405 pass**, 3 skipped (opt-in live tests), with 8 detector and impact tests, 2 worker job tests and 3 Stack Watch interface tests |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **142/142 pass** (checker against real registry runs, the Stack Watch API, export and schema checks for `watches` and `watch_alerts`) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass**; the project journey watches an option, checks it and sees that nothing affects it; axe clean |
| Production builds | `pnpm build` | Pass: API 290.1 KB, worker 104.3 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the two moderate advisories are unchanged (KI-26, KI-57) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `94a7456`, the whole slice (run 48481115791, both jobs) |

### What the tests prove
- **Detector (golden):** no change, the same price written differently, price up and down per price, a price that can no longer be confirmed, retiring within 90 days (not later), retired, deprecated, removed; stable keys; cost before and after exact (USD 32 → 42 in the golden case), unknown when a price is unknown; conventional parts left out.
- **Checker (real registry runs):** a new catalog run that raises the watched model's price and an unwatched model's price raises exactly one alert, for the watched model; checking twice still gives one; the price going back resolves it; keeping the new prices re-baselines so the change is not raised again.
- **API:** watch an option, check now, a doubled price shows the part it affects, that it still works, today's pick and a higher cost; keep closes the alert; a retired model "no longer works" and today's pick is a different model or none; other workspaces get 404; stop watching.
- **Worker:** re-checks after an ingest that brought new data, logging counts only; skips it when every source failed.

### Review
Self-review (no independent reviewer). Found and fixed: the stored option record has no graph (it lives in its own tables), so watches read it without one; the "today's rule still picks this model" comparison compared a model key with a display name (now names only). Process note: the API test was written before the routes but not run red in between (ledger ruling). No model calls; no AI spend in this slice.

## Slice 9 · ProofLab (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 413 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/prooflab`) |
| Unit and component tests | `pnpm test` | **392/392 pass**, 3 skipped (opt-in live tests): vault, Anthropic and OpenAI adapters, evaluators, run planning and summaries, the ProofLab interface |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **139/139 pass** (keys, task sets, runs, export, schema checks for the four new tables) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass**; the project journey adds three keys (never shown again), saves an example, adds a runnable model, runs it and sees measured results; axe clean on the section |
| Production builds | `pnpm build` | Pass: API 269.8 KB, worker 93.8 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; two moderate advisories: the earlier one (KI-26) and `@stablelib/ed25519` through the Anthropic SDK's unused webhook helper (KI-57) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `feaa304`, the whole slice (run 47230863499, both jobs) |

### Live check (real Gemini through the ProofLab path, 2026-12-03, `gemini-3.5-flash-lite`)
| Example | Check | Result | Latency | Tokens in / out | Measured cost |
|---|---|---|---|---|---|
| Capital of France, city name only | exact "Paris" | pass | 1.8 s | 15 / 1 | USD 0.000007 |
| JSON with city and country for Rome | JSON with `city`, `country` | pass | 1.2 s | 17 / 24 | USD 0.0000651 |
- Two runs of the opt-in test (`packages/prooflab/src/prooflab.live.test.ts`), about USD 0.00015 in total, outside the spend guard like other live checks (KI-45). Anthropic and OpenAI are not checked live yet (KI-56).

### What the tests prove
- **Keys:** a key is checked with a free call, stored sealed (the database row does not contain it), bound to its workspace and provider, never in responses, logs or the export; a rejected key and a server without a master key are refused plainly; tampered or foreign ciphertext does not open.
- **Adapters:** Anthropic and OpenAI stream text only, report usage including cached input, map length, refusal and HTTP failures to Omniop's terms without the SDK's message, send no sampling parameters to Anthropic, and check keys by listing models.
- **Engine:** exact, contains and JSON checks (including one fenced block); the worst case equals the spend guard's bound; runs over 20 examples, 4 models, 80 calls or the spend limit are refused; confirmation above USD 0.50 or 20 calls; cost per correct answer is exact and "none passed" when nothing passed; a person's verdict wins.
- **Runs:** every example on every model with measured cost per correct answer; one retry on a busy provider; an auth failure recorded without the key; a run stops before a call that could pass the limit; cancelling stops between calls; one run at a time; restarts mark runs interrupted; other workspaces see nothing; runs are in the export.
- **Web:** keys are sent once and only labels appear; examples save with each kind of check; models without an adapter or a key cannot be chosen, other runnable models can be added; cost confirmation; replies render as text.

### Review
Self-review (no independent reviewer). Found and fixed: a hard-coded healthy status in the new adapters (now a real model listing); a cancel that looked finished before the call in progress had stopped (now finished only when the runner closes the run); options made only of providers Omniop cannot run left nothing to test (added the runnable-model picker, found by the end-to-end test); the API build could not resolve the new SDKs (declared in the API's dependencies). Process notes: Task 3 was first committed with one failing test after a missed fixture edit (fixed in the next commit, ledger ruling); several scripted edits missed text that Biome had reformatted and were redone with exact edits.

## Slice 8 · Unit Economics (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 385 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/economics`) |
| Unit and component tests | `pnpm test` | **370/370 pass**, 2 skipped (opt-in live tests), with 8 golden economics tests and 5 simulator tests |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **130/130 pass** (adds the economics API, export and the schema check for `project_economics`) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass**; the project journey enters a price and hosting, sees break-even, saves, reloads and keeps the figures; axe clean on the new section; no sideways scroll at 390 px |
| Production builds | `pnpm build` | Pass: API 222.5 KB, worker 84.9 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `81189ab`, the whole slice (run 47218784058, both jobs) |

### What the tests prove
- **Engine (golden, hand-computed):** AI cost at 100 / 1,000 / 10,000 / 100,000 people; twice the usage, a 30 % AI price rise and 50 % cache reuse give exact values; no cached price means no saving and a note; payment fees are a percentage of revenue plus a fixed fee per paying customer, and nothing when the product is free; fixed costs are counted once; break-even is exact (80 people in the golden case); a free product or a price below the cost of serving a customer never breaks even; parts without a priced option are left out and counted.
- **API:** figures start at zero and unsaved, with uses per person from the brief; invalid figures are refused; saved figures read back; another workspace gets 404; figures are in the data export and go with the project.
- **Web:** the four sizes, the estimate label and the "hosting not included" notice; recalculation happens without a request; losses show a minus sign; switching option changes AI cost; a mistyped figure keeps the last valid ones and disables saving.

### Review
Self-review (no independent reviewer). Found and fixed: a free product was charged the fixed payment fee on payments that never happen (golden test caught it); on a phone, the table title was clipped inside the scrolling box and amounts wrapped over two lines (seen in screenshots). Process note: the simulator tests were written before the component but not run red in between. No model calls; no AI spend in this slice.

## Slice 7 · Architecture Blueprint (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 371 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/blueprint`) |
| Unit and component tests | `pnpm test` | **353/353 pass**, 2 skipped (opt-in live tests), with 11 blueprint engine and 5 blueprint UI tests |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **129/129 pass** (candidates, storage and graph queries, API) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass**; the project journey now designs options from the fixture registry, opens a model's evidence page link, passes axe on the options and has no sideways scroll at 390 px |
| Production builds | `pnpm build` | Pass: API 217.0 KB, worker 82.5 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `f9a6ad4`, the whole slice (run 47208070716, both jobs) |

### What the tests prove
- **Candidates:** only direct providers, not retired, with usable (not disputed) prices; modality, tool-use and open-weight needs are respected; stale values are flagged; evidence lists each used field with sources and dates.
- **Engine:** a payments-only project gets one option with no models and no AI spend; one model serves every language component when it can; each profile follows its stated rule; identical options merge and state every rule they satisfy; a need with no candidate is an explicit gap; costs equal hand-computed exact values; every assumption shows its origin; an explanation with a price not in the evidence is caught.
- **Storage and API:** generations increment and old ones stay; edges cannot point outside their architecture; "what depends on X" and "what costs most" are answered from the graph; drafts get 409, another workspace 404; a later brief edit shows as "requirements changed" until designed again; architectures are in the data export and removed with the account.
- **Web:** tabs with their rule in words, an estimate range, model links to evidence pages, gaps marked "Not estimated", a diagram with a text list of every connection, and the assumptions.

### Review
Self-review (no independent reviewer). Found and fixed: gaps showed "No AI spend", which understated cost (now "Not estimated", test added); merged options said only "the same models" without naming their rules (now each rule is stated, test added); the selected tab used a colour token that does not exist, leaving its text invisible (seen in the phone screenshot); `meets` was not exported from the registry package. No model calls; no AI spend in this slice.

## Slice 6 · Project intelligence (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 352 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/intelligence`) |
| Unit and component tests | `pnpm test` | **336/336 pass**, 2 skipped (opt-in live tests), with 28 intelligence tests |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **118/118 pass** (22 files) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **61/61 pass** (adds the project intake journey and `/projects` quality checks) |
| Production builds | `pnpm build` | Pass: API 183.7 KB, worker 74.0 KB, web with `/projects` and `/projects/[id]` |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `846fbd9`, the whole slice (run 47010585881, both jobs) |

### Live extraction baseline (real Gemini, 2026-12-03, `gemini-3.5-flash-lite`, 12 labelled synthetic descriptions)
| Run | Unusable replies | Capability recall | Capability precision | Calls | Tokens in / out | Cost at registry prices (USD 0.30 / 2.50 per 1M) |
|---|---|---|---|---|---|---|
| First baseline | 2 of 12 | 58 % | 96 % | 15 | 11,338 / 3,385 | about USD 0.012 |
| After the fix (prompt example for lists, structural list repair, implied capabilities) | **0 of 12** | **91 %** | 70 % | 12 | 9,357 / 3,260 | about USD 0.011 |
- Root cause of the unusable replies: the model wrote a list field as one fact holding an array; now prompted with an example and split structurally (nothing invented).
- Precision is measured against strict labels (what each description asks for); most extras are implied accounts and data storage, marked Assumed and removable (KI-44).
- Earlier attempts the same day: two runs whose console report was lost (fixed by writing a report file) and one stopped by Gemini's per-minute limit (now paced at 5 s per call). Total evaluation spend outside the guard: about USD 0.05 (KI-45).

### What the tests prove
- **Validation:** only schema-valid briefs with capabilities from the fixed vocabulary are saved; a stated fact must quote the description or becomes Assumed; the model can never mark facts answered or edited; one repair, then a plain refusal with nothing saved; an instruction hidden in the description changes nothing.
- **Verdicts and questions:** each of the 24 capabilities has a verdict rule; payments and accounts are conventional software, summaries need AI, classification is optional with both routes; at most five questions in impact order, skipped ones remembered and never asked again, defaults recorded as Assumed, stated facts never overwritten.
- **API:** extraction goes through the spend guard as `extraction` with its own daily limit; busy providers, the cap and unreadable output save nothing; edits are re-validated and marked edited; another workspace sees nothing; logs never contain the description.
- **Data:** projects and every brief version are in the export and removed with the account.
- **Web:** the intake journey works end to end (Plan mode, answer, skip, edit, confirm, reload, linked conversation); the filled project page and `/projects` pass the accessibility, layout and tap-target checks.

### Review
Self-review (no independent reviewer). Found and fixed: a skipped question with no default value would have been asked again (now remembered); fact fieldsets inside a definition list (axe); the live evaluation's lost console output and rate limiting. Process notes: two helpers (prompt utilities in Slice 4, the development extraction stand-in here) were written in the same step as their tests.

## Slice 5 · Model Explorer (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 320 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages) |
| Unit and component tests | `pnpm test` | **300/300 pass**, 1 skipped (opt-in live test), 62 files |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **109/109 pass** (20 files) |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **58/58 pass** in Chromium against production builds (adds models 2 and quality for `/models`, a model page and comparison) |
| Production builds | `pnpm build` | Pass: API 142.5 KB, worker 67.2 KB, web with `/models`, `/models/[provider]/[...model]`, `/models/compare` |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `df56cfc`, the whole slice (run 47005931360, both jobs) |

### Live data (omniop_dev, 2026-12-03)
- New fields from a live ingestion: modalities, tool use, reasoning and open weights for 9,813 offerings; release date 9,774; knowledge cut-off 5,281; retirement date 310 (LiteLLM). Overnight source changes opened 3 new price disagreements.
- Current values: full rebuild of 116,019 values in 5.2 s (single-source 114,984, agreed 860, disputed 175); a live models.dev run including the refresh takes 8.5 s.
- Explorer queries over 10,788 offerings: 32–115 ms. A "max input price USD 1" filter hides and counts 505 models whose price is disputed or not listed.

### What the tests prove
- **Honesty:** every value shows Verified, Agreed, One source, Sources disagree or Not listed (never zero), staleness in days, and each source's value with first-seen and confirmed dates; disputed values show both sources without a click; no ranking words appear on comparison.
- **Filters:** numeric filters admit only usable values and count what they hid; retired models (deprecated or past retirement date) are hidden unless included; search is case-insensitive; sorting puts missing values last; filters live in the URL.
- **Data:** a malformed source value drops that field only; admin-checked values must use stored forms; current values refresh with every run and dispute resolution in the same transaction and a full rebuild reproduces them; model keys containing slashes round-trip through URLs and the API.
- **Web:** `/models`, a model page and comparison have no serious axe violations in either theme, no sideways scroll at 390/768/1440 and 44 px targets on touch.

### Review
Self-review (no independent reviewer). Found and fixed: duplicate table-plus-card markup that repeated every link for screen readers; 20 px checkboxes and name links (now 44 px targets); "1 models"; filters filling a phone's first screen; disputed values hidden behind a click. The e2e run exposed KI-39 (one shared per-address API limit behind the web proxy), escalated to before the first invited users.

## Slice 4 · Provider layer, spend guard & chat (2026-12-03): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 293 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `@omniop/providers` and `@omniop/spend`) |
| Unit and component tests | `pnpm test` | **276/276 pass**, 1 skipped (the opt-in live test), 57 files |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **96/96 pass** (17 files) on PostgreSQL 16 + pgvector locally; 80/80 three runs in a row after the cursor fix |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **50/50 pass**, three full runs in a row, in Chromium against production builds, using the scripted fake provider (smoke 1, theme 5, entrance 3, welcome 5, quality 30, auth 2, journey 1, registry 1, chat 2) |
| Production builds | `pnpm build` | Pass: API 127.7 KB (Gemini SDK external), worker 57.7 KB, web with `/chat` and `/chat/[id]` |
| Built API | `node apps/api/dist/server.js` | Starts with the new dependencies; `/v1/health` 200 |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| Live Gemini (opt-in) | `LIVE_PROVIDER_TESTS=1 … gemini.live.test.ts` | **Pass** against `gemini-3.5-flash-lite` (2026-12-02) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `0da6134`, the whole slice (run 47001515137, both jobs) |

### Live run through the whole stack (real Gemini, 2026-12-03)
Built API and web against `omniop_dev` (registry ingested live), the browser driven by Playwright: one full reply and one stopped after its first words.
| Reply | Input tokens | Output tokens | Reserved (worst case) | Recorded cost | Note |
|---|---|---|---|---|---|
| "In two sentences: what is a context window, in plain words?" | 135 | 53 | USD 0.0053375 | **USD 0.000173** | Complete in about 1.9 s |
| A 300-word request, stopped mid-reply | (1,099 bound) | (2,048 bound) | USD 0.0054497 | **USD 0.0054497** (estimate) | No usage after a client-side abort, so charged at the worst case, as designed |
- The API log for the run (28 lines) contains no message text and no warnings or errors.
- Before this, five adapter-level calls (probes and the live test) used about 35 input and 50 output tokens, under USD 0.0002 at list price; they did not go through the guard.
- `gemini-2.5-flash-lite` returned "no longer available to new users", although both catalogs list it; the default moved to `gemini-3.5-flash-lite` (ADR-031). Gemini 3.x rejects `thinkingBudget: 0`; the adapter uses `thinkingLevel: MINIMAL` there.

### What the tests prove
- **The cap holds:** a call that could pass the monthly cap is refused before anything is saved or sent; 20 concurrent calls with room for 5 admit exactly 5 (13 got through when the lock was removed as a check); per-person daily USD and message limits reset at UTC midnight; last month's spend does not count; the pause switch refuses everything at once; a model the registry cannot price is never called.
- **Money is exact:** nano-dollar BigInt arithmetic rounded up (`3 tokens × USD 0.0001/1M` is `USD 0.000000001`, not zero); cached tokens at the cached price; disputed prices at the highest source value.
- **Replies:** streamed events arrive in order and the reply is saved with its cost; closing the connection keeps the partial reply as stopped, charged at the worst case; a provider failure ends as failed with a plain reason and Try again completes it; refusals are kept and explained; Edit replaces what followed; titles come from the first message.
- **Isolation and privacy:** another workspace's conversations and messages are invisible and 404 everywhere, enforced also by composite foreign keys; logs never contain what people wrote or what the model replied; the export includes conversations, feedback and AI usage; account deletion leaves no trace; the ledger keeps spend with the person removed.
- **Web:** Markdown replies drop raw HTML and script links; Enter sends, Shift+Enter adds a line, Send becomes Stop while streaming; e2e shows a partial reply before the end (the web proxy does not buffer), then reload, copy, feedback, stop, try again, edit, search and delete; `/chat` has no serious axe violations in either theme, no sideways scroll and 44 px controls on touch; screenshots at 390/768/1440 reviewed by eye.

### Review
Whole-branch self-review (no independent reviewer; the founder's instructions do not ask for subagents). Found and fixed during the slice, each with a test that failed first: the conversation-list cursor dropped PostgreSQL's microseconds and could skip conversations (seen as a flaky test); a signed-in welcome draft overwrote text typed before it loaded (a Slice 2 bug the new e2e exposed); the e2e sign-in helper raced the asynchronously delivered code email. The final review found one Important issue, fixed with a test that failed first: the per-minute chat limit was keyed by network address, which behind the web proxy every person shares; it is now per person (`the per-minute reply limit is per person, not per network address`). Visual review fixed a cramped phone header, the streaming caret dropping below the text and a clipped placeholder.

## Slice 3 · Registry & ingestion (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 239 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including the new `@omniop/registry`) |
| Unit and component tests | `pnpm test` | **212/212 pass** (44 files) |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **54/54 pass** (12 files) on PostgreSQL 16 + pgvector locally |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **46/46 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 28, auth 2, journey 1, registry 1) |
| Production builds | `pnpm build` | Pass: API 79.8 KB, worker 47.8 KB (registry bundled), web with `/admin/registry` |
| Built worker | `node apps/worker/dist/index.js`, then SIGTERM | Starts with queues `system.heartbeat` and `registry.ingest`; stops cleanly |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical; the one moderate advisory is unchanged (KI-26) |
| CI (GitHub Actions) | workflow `ci` | **Success** on `fb08dad`, `76994e5`, `974287f` and the final commit `2b6199d` (run 46955349498, both jobs); the run for `7b404ef` was superseded by the next push |

### Live ingestion (real data, 2026-12-02, `pnpm registry:ingest` against `omniop_dev`)
| Source | Offerings | Values stored | Skipped (malformed) | Ignored (unmapped provider) | Time |
|---|---|---|---|---|---|
| models.dev `api.json` | 9,813 | 47,983 | 0 | 0 | 4.1 s |
| LiteLLM `model_prices_and_context_window.json` | 1,259 | 4,636 | 3 | 5,976 | 0.5 s |
- Two later live runs the same evening inserted **0** values and confirmed all 47,983 + 4,636 (2.1–2.4 s and 0.4 s): the sources had not changed, and nothing was duplicated.
- Open disputes after the run: input price 11, output price 11, cached-input price 13, most output tokens 130, most input tokens 7 (KI-31). The first live run had shown 55 false context-window disputes (input limit compared with total context); fixed by the separate `max_input_tokens` field before these numbers were taken.

### What the tests prove
- **Exact prices:** per-token prices convert by decimal shifting (`3e-7` → `0.3`, never `0.30000000000000004`); bad numbers are rejected, not rounded.
- **Untrusted sources:** wrong types, missing fields and unsafe keys are skipped and counted; a non-object document, an HTML page, a body over 25 MB and a 30 s timeout each fail the run with a named reason while earlier data stays untouched; one failing source does not stop the others.
- **History:** an unchanged value only moves its last-confirmed date; a price that changes and changes back keeps all three observations; a dropped model keeps its values and goes stale after 7 days; nothing is deleted.
- **Disputes:** sources differing by more than 0.5 % open exactly one dispute per offering and field, which closes when they agree again; an admin-verified value wins until a source changes after it, which reopens review.
- **API and page:** search needs a signed-in person, admin routes refuse everyone else (401/403), resolving needs an https link and a value that fits the field, and an admin resolves the fixtures' real Gemini 2.5 Pro price disagreement end to end, after which the API reports the value as verified.
- **Web:** `/admin/registry` has no serious or critical axe violations in either theme (also checked with the tables and the open form on screen), no sideways scrolling at 390/768/1440 and 44px controls on touch.

### Review
Whole-branch self-review (no independent reviewer; the founder's instructions do not ask for subagents). Findings fixed during the slice: false context-window disputes (new `max_input_tokens` field), rounding-noise disputes on token counts (same 0.5 % tolerance), a fragile error-name check in the ingestion loop, a screen-reader-only header that made the page scroll sideways on phones, an ambiguous "Resolve" button label, and a decimal keypad offered for text and whole-number fields.

## Slice 2 · Accounts & privacy foundation (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 196 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages) |
| Unit and component tests | `pnpm test` | **167/167 pass** (35 files) |
| Integration tests | `DATABASE_URL=<omniop_test> pnpm test:integration` | **41/41 pass** (9 files) on PostgreSQL 16 + pgvector locally |
| End-to-end | `DATABASE_URL=<omniop_test> pnpm test:e2e` | **43/43 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 26, auth 2, journey 1) |
| Production builds | `pnpm build` | Pass: API 58.2 KB (Better Auth external), worker 12.9 KB, web |
| Dependency audit | `pnpm audit --prod --audit-level high` | Pass: no high or critical. One **moderate** advisory (esbuild dev server, via drizzle-kit), not reachable at runtime: KI-26 |
| CI (GitHub Actions) | workflow `ci` | **Success** on `c699108` (run 46902682577, both jobs): the whole slice except the final review-fix commits. GitHub Actions started **no run** for `d78d23d` and `f2f3d06` (pushed after a session pause; the workflow is active, cause not visible from the session). Both are verified locally with every check above on the final commit; to be confirmed in Actions (KI-27) |

### What the tests prove
- **Invite gate:** an invited person signs in with an emailed code and gets a personal workspace; an uninvited address gets the same answer and no code or account; admins need no invite; expired, revoked and other people's invites let nobody in; an invite that expires between code and sign-in is refused at account creation, which Google/GitHub sign-ups also pass through.
- **Code safety:** three wrong codes burn the code; a fourth code request within a minute is refused; codes are stored hashed and never appear in logs (nor do email addresses).
- **Isolation:** one person can never read or overwrite another's draft, even with the other workspace's id; a schema test makes every table global by design or workspace-scoped.
- **Privacy:** learning from usage is off by default; consent events are recorded only on change; the export holds drafts, consent history and sign-in methods but no token; deletion needs the typed email and a recent sign-in, then leaves no trace of the person in any column of any table (mutation-checked) and leaves others untouched.
- **CSRF and redirects:** cross-site sign-in, privacy and draft requests are refused; after sign-in only same-site paths are followed.
- **Honesty:** without an email transport, sign-in by code says so (503) and the page explains; Google/GitHub buttons appear only when configured; invites say whether the email went out.
- **Web:** sign-in, account, waitlist and admin pages have no serious or critical axe violations in either theme, no sideways scrolling at 390/768/1440, and 44px controls on touch; the full journey (waitlist → invite → sign-in → draft kept across a reload → export → deletion → no further code) passes end to end.

### Review
Whole-branch self-review (no independent reviewer; the founder's instructions do not ask for subagents). It found and fixed two Important issues, each with a test that failed first: (1) a deployment that forgot `NODE_ENV` would have fallen back to the public development auth secret and the readable development mailbox, so development defaults now require `NODE_ENV` to be explicitly `development` or `test`; (2) a signed-in draft edit that could not be saved (offline, expired session) was lost, so it now stays on the device until the workspace is reachable. One minor item is deferred (a non-JSON error body is reported as a network error). Open items are KI-21 to KI-26.

## Slice 1 · Brand & design system (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 123 files) |
| Typecheck | `pnpm typecheck` | Pass (all packages, including `next typegen`) |
| Unit and component tests | `pnpm test` | **104/104 pass** (21 files): mark geometry, SVG, ICO, lockup drift, contrast and token parity, theme and toolbar colour, storage, entrance modes and budget, caret flight (including interruption), draft, theme toggle, FocusMark/FocusLockup, composer |
| Integration tests | `pnpm test:integration` | **7/7 pass** (3 files), unchanged by this slice |
| End-to-end | `pnpm test:e2e` | **29/29 pass** in Chromium against production builds (smoke 1, theme 5, entrance 3, welcome 5, quality 15) |
| Production builds | `pnpm build` | Pass: API 13.9 KB, worker 5.9 KB, web with `/` static and `/status` dynamic |
| Dependency audit | `pnpm audit --prod --audit-level high` | No known vulnerabilities |
| Asset generation | `pnpm --filter @omniop/brand generate` | Reproducible: re-running leaves every committed asset byte-identical |
| CI (GitHub Actions) | workflow `ci`, run 46825478972 on `720d732` | **Success**: both jobs (lint, typecheck, tests, builds, e2e; dependency audit) |

### Accessibility and layout (automated, in the e2e suite)
- axe-core 4.14 (WCAG 2.0/2.1/2.2 A and AA plus best practice): **no serious or critical violations** on `/` and `/status`, in both themes.
- No console errors, failed requests or 4xx/5xx responses on load; Host Grotesk and Fragment Mono load, in both themes.
- No sideways scrolling at 390×844, 768×1024 and 1440×900, even with a very long unbroken prompt.
- Every control at least 44×44px on phone and tablet sizes (touch emulation).
- No stray scrollbar at 768×1024 and 1440×900; the prompt and its examples stay above the fold on 1366×657 and 1440×789 laptop windows.
- Contrast is enforced by unit tests: every text colour at least 4.5:1 on background and surface, focus ring and control borders at least 3:1, in both themes. The measured table is in `docs/brand/README.md`.
- Keyboard: skip link reaches the main content; arrow keys move between the two modes (native radios); Enter submits, Shift+Enter adds a line.

### Motion
- First visit plays the full entrance, a reload plays the brief one; with reduced motion nothing moves (only the focus border's colour fades) and everything is visible immediately.
- Every entrance animation ends within 1.6 s (read from each animation's delay plus duration); the caret flight is budgeted by a unit test.
- With a mouse, the mint point flies into the prompt, which ends focused with no leftover flight element; touch screens never autofocus.

### Visual review (MotionSites rubric)
Screenshots at phone 390×844, tablet 768×1024 and desktop 1440×900 in both themes, plus laptop windows (1366×657, 1440×789), an early frame (0.35 s) and an entrance contact sheet, all reviewed by eye.
- **Round 1:** average 7.6. Composition 6: on a 1366×768 laptop the prompt sat below the fold. Polish 7: in dark, the selected mode looked pressed in.
- **Fixes:** "Private beta" moved to the header; tighter rhythm on short windows; display size also follows window height; new tested `selected` colour; header home link enlarged to a 44px tap target; entrance retimed into its 1.6 s budget; placeholder contrast raised to AA; header now draws the generated brand lockup.
- **Round 2:** average about 8 with no score under 7 (signature 7, all others 8; media not applicable). No blocking issues.

### Review
Author self-review of the whole branch (no independent reviewer was used). It found and fixed three issues, each now covered by a test: the caret flight could take focus from someone interacting during its 520 ms; light-theme visitors saw the wrong theme icon until the app loaded; the browser toolbar colour followed the system theme instead of the app's. Open items are in `KNOWN_ISSUES.md` (KI-16 to KI-20).

## Slice 0 · Foundation (2026-12-02): passing
| Check | Command | Result |
|---|---|---|
| Lint & format | `pnpm lint` | Pass (Biome, 63 files) |
| Typecheck | `pnpm typecheck` | Pass (7 packages, TypeScript 6.0.3) |
| Unit tests | `pnpm test` | **35/35 pass** (7 files) |
| Integration tests | `pnpm test:integration` | **7/7 pass** (3 files) on PostgreSQL 16.15 + pgvector 0.6.0 locally; PostgreSQL 17 + pgvector in CI |
| End-to-end | `pnpm test:e2e` | **1/1 pass**: Chromium against production builds of API and web; no console errors |
| Production builds | `pnpm build` | Pass: API bundle 13.9 KB, worker 5.9 KB, web (Next.js 16.4.6) |
| Dependency audit | `pnpm audit --prod --audit-level high` | No known vulnerabilities |
| CI (GitHub Actions) | workflow `ci`, run 46792656011 on `c340174` | **Success**: both jobs |

### Behaviours verified beyond the automated suite
- **Built API:** `/v1/health` 200; `/v1/health/ready` 200 (database + pgvector); unknown route → 404 in the error contract with a request id; `nosniff` and `x-request-id` headers; SIGTERM → graceful shutdown, exit code 0.
- **Built worker:** logs `worker started`; SIGTERM → `worker stopped`, exit code 0; zero error logs.
- **`pnpm dev`:** web, API and worker start together; web renders `API: ready`; the same-site proxy `/api/v1/health` returns 200.
- **API down:** the web page still returns 200 and renders `API: unreachable`.
- **Concurrent migrations:** without the advisory lock, two simultaneous migrators failed 3/3 (`duplicate key … pg_namespace_nspname_index`); with the lock, 3/3 pass. Pinned by the integration test.

### Review
Whole-branch review was an author self-review (no independent reviewer was used). No Critical or Important findings; five Minor items deferred to the slices that own them (see `KNOWN_ISSUES.md`).
