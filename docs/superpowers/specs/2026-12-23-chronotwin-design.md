# ChronoTwin: stress-test a plan's AI bill before launch

_2026-12-23 · approved by Jaiwin in conversation ("Start with ChronoTwin … then ArchCompiler")_

## Why
A plan's cost assumes one clean call per use. Real apps resend conversations, work in steps, ask
again when an answer is unusable, and attract heavy users. In a survey, about 85% of organisations
misjudged AI costs by more than 10%, nearly always too low (Benchmarkit/Mavvrik, via CIO Dive).
People should meet the bad month here, not on their card statement.

## What the person gets
1. A normal month, a bad month (1 in 10) and a very bad month (1 in 100), beside the plan's figure.
2. What pushes the bill up most, in order.
3. Limits to switch on (steps, retries, history, caching, answer length, uses a day, monthly stop),
   each with what it saves in a bad month and what it costs the people using the app.
4. The next 12 months if use grows, and when the budget is crossed.
5. The busiest minute against the provider's rate limits, and what an outage stops.
6. The same stress applied to every option, so the cheapest plan is not the most fragile one.
7. The chosen limits in the developer handoff.

## Rules
- Plain arithmetic, in the browser: no AI call, no cost, no waiting. The same inputs always give the
  same answer (seeded).
- With every behaviour neutral, the result **equals the plan's own figure**.
- Every comparison replays the same 10,000 months, so a limit's saving is the limit's doing and not
  luck. No limit makes a month dearer, with one true exception that is modelled: trimming old
  messages changes the start of what is sent, so a cache can no longer reuse them.
- Starting values are Omniop's assumptions, labelled so and editable. They are not measurements, and
  no result may be quoted as a fact about AI apps in general.
- Omniop has no sourced rate limits, so it asks for them and never guesses.

## How a month is worked out
Each behaviour has a usual and a bad value. A simulated month draws each from a triangle whose peak
is the usual value, reaching the bad value on one side and half way to the best possible value on
the other. For one AI part, with `I` tokens in, `O` out:
- history: message *n* of a conversation resends the *n − 1* before it (their text and answers);
- steps: step *k* resends everything so far plus what the earlier steps brought back;
- redone calls: each is billed again, `1 / (1 − r)` calls on average, or fewer with a retry limit;
- caching: only text already sent can be reused, only on models with a listed cached price;
- stuck uses: a few uses per 10,000 loop until the step limit (50 when there is none).

## Approaches considered
1. **Ranges multiplied together** (today's half-to-double): simple, but says nothing about causes.
2. **Simulating every single request**: realistic queues, but slow in a browser, and needs traffic
   data nobody has before launch.
3. **Simulating months from per-use formulas** (chosen): instant, explainable line by line.

## Not in this version
Learning from a live app's real usage; provider rate limits filled in from a source; a price for
writing to a cache (the catalogue does not hold it, so the page says it is left out).

## ArchCompiler builds on this
The saved limits become the rules real code is checked against. It has its own design.
