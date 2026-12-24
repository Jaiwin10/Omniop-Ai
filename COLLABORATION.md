# Working together on Omniop

Two founders, each working with their own AI coding session, on one repository. These rules keep
us from undoing each other's work. Humans and AI sessions follow the same rules.

## The one rule
**`main` on GitHub is the only truth.** The live site is built from `main` and nothing else. Never
change the live site by hand, and never deploy a branch.

## How a change travels
1. **Start from the latest `main`:** `git checkout main && git pull --ff-only origin main`, then
   make a branch named `<kind>/<short-name>` (for example `fix/budget-words`, `slice/22-payments`).
2. **Say what you are starting, where the other person can see it:** push the branch and open a
   **draft pull request** right away, titled with what you are building. The list of open pull
   requests on GitHub is the shared "in progress" list; check it before starting anything.
3. **Keep it small.** One idea per pull request. Several small pull requests beat one large one.
4. **Open a pull request into `main`.** Write what changed for a person, what you tested, and
   anything you are unsure about. No AI credit lines in commits or pull requests.
5. **The other founder reviews** (or asks their AI session to review) and merges once every check
   is green. If a check fails, the author fixes it; a failure that also happens on `main` is noted
   in the pull request, not ignored.
6. **After merging, deploy** from Cloud Shell, always from `main` (until deploys run
   automatically). Switching to `main` first matters: pulling while on another branch would merge
   `main` into that branch and deploy unmerged work.
   `cd ~/Omniop-Ai && git checkout main && git pull --ff-only origin main && bash deploy/cloud-run.sh`

## Numbers in the records
`DECISIONS.md` (ADR-…) and `KNOWN_ISSUES.md` (KI-…) are numbered. Two branches can pick the same
number. **Right before merging, pull `main` and renumber yours to the next free number** if it is
taken. Never renumber someone else's entry.

## Things that are decided (ask before changing them)
- **The home page is an experience, not a chatbot** (ADR-058, ADR-059: satin behind the whole page, frosted bar, hold to enter, ripples): satin first screen with the living
  Lens mark and the name, the story as you scroll, and the prompt at the end. New features add to
  the story or the app pages; they don't put a chat box back on the first screen.
- **The Lens mark** is the logo everywhere (ADR-056). Monochrome plus mint, at most two typefaces,
  reduced motion always respected (see CLAUDE.md, "Design work").
- **Screens are flat pages, not stacks of cards** (ADR-074): `DESIGN.md` has the rules and the shared
  classes to use for anything new.
- **Honest copy:** while `AI_PROVIDER_TIER=free`, nothing may say "never used for training".
- Everything in CLAUDE.md's "Non-negotiable rules".

## In progress
Open pull requests (drafts included) on GitHub: https://github.com/Jaiwin10/Omniop-Ai/pulls
