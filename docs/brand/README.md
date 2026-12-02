# Omniop brand guidelines

Omniop helps people decide how to build with AI. The identity is called **Focus**: many options narrowing to one clear decision. Three circles meet at a single point, and the mint point marks the decision. In the product, that same point becomes the cursor where you start typing.

Everything here is generated or enforced in code. If this page and the code disagree, the code wins; fix this page.

| What | Source of truth |
|---|---|
| Mark geometry | `packages/brand/src/geometry.ts` (tested) |
| Asset files | `docs/brand/assets/`, written by `pnpm --filter @omniop/brand generate` |
| Lockup layout | `packages/brand/src/lockup-data.ts` (generated with the assets; a test fails if they drift apart) |
| Colours, type, motion tokens | `packages/ui/src/tokens.css` and `tokens.ts` (a test keeps them identical and checks contrast) |
| Entrance motion | `apps/web/app/entrance.css`, `apps/web/lib/entrance.ts`, `apps/web/lib/caret-flight.ts` |

## The mark

Three circles, internally tangent at one point at 45° up and to the right, with the mint point where they meet. Drawn on a 64-unit grid.

| Variant | Circles (radius) | Stroke | Mint point | Use |
|---|---|---|---|---|
| **Mark** | 27, 18, 9 | 3.6 | radius 4.4 | Anywhere the mark is 24px or larger |
| **Glyph** | 24, 11 | 7 | radius 7 | Favicons, tab icons and anything under 24px |

Why two variants: at 16px the full mark's stroke would be 0.9px and break up; the glyph's stroke is still 1.75px. At 24px the full mark's stroke is 1.35px, its smallest comfortable size.

### Files

| File | Use |
|---|---|
| `omniop-mark-dark.svg`, `omniop-mark-light.svg` | The mark on ink or paper backgrounds |
| `omniop-mark-mono.svg` | One colour (`currentColor`), for print, embossing or single-colour placements |
| `omniop-glyph-dark.svg`, `omniop-glyph-light.svg` | Small sizes |
| `omniop-wordmark-dark.svg`, `omniop-wordmark-light.svg` | The wordmark alone |
| `omniop-lockup-dark.svg`, `omniop-lockup-light.svg` | Mark and wordmark together (the default logo) |
| `omniop-app-icon.svg`, `omniop-app-icon-square.svg`, `omniop-app-icon-{1024,512,192}.png` | App and home-screen icons |
| `omniop-favicon-32.png` | Favicon preview; the site serves `apps/web/app/favicon.ico` (16 + 32px) and `icon.svg` |

### Lockup

The wordmark is lowercase **omniop** in Host Grotesk Medium, tracked −0.045em, converted to outlines. In the lockup the mark is **1.04em** tall (em = the wordmark's font size), sits **0.36em** before the wordmark, and is centred on the lowercase x-height. The whole lockup is 4.66em wide and 1.12em tall. The app header draws the same generated lockup, so it never shows the wordmark in a fallback font.

### Clear space and minimum sizes

- **Clear space:** keep a quarter of the mark's height clear on every side (16 of its 64 units). Around the lockup, use a quarter of the mark's height as well.
- **Mark:** 24px or larger. Below 24px, use the glyph.
- **Lockup:** wordmark at 23px or larger (the lockup is then 26px tall and its mark 24px). For smaller placements, use the wordmark alone.

### Don't

- Rotate the mark or move the meeting point: it always sits at 45° up and to the right.
- Make the circles concentric or add rings (it turns into a target), or change their proportions.
- Recolour the mint point, swap mint for another accent, or add a second accent.
- Add gradients, glows, shadows or outlines to the mark or wordmark.
- Stretch, skew, or retype the wordmark in another font.
- Place the mark on busy imagery without a solid ink or paper field behind it.

## Colour

Monochrome plus one accent. **Mint marks meaning:** the decision point, keyboard focus, the primary action and confirmations. It is never decoration, never a large background (except the primary button), and never a gradient.

| Name | Dark theme | Light theme | Role |
|---|---|---|---|
| Ink | `#0A0A0B` | `#121214` (text) | Background in dark, text in light |
| Paper | `#EDEDEB` (text) | `#F7F7F4` | Text in dark, background in light |
| Surface | `#141416` | `#FFFFFF` | Cards, the prompt |
| Mint (graphics) | `#3DF2A9` | `#00A66B` | The point, icons, the primary button |
| Mint (text) | `#3DF2A9` | `#00764C` | Mint words and the light theme's focus ring |

Dark is the default; the light theme is a full equal, not an afterthought. Text on a mint fill is always ink: white on light-theme mint measured 3.15:1 and fails.

### Measured contrast

Measured from `packages/ui/src/tokens.ts` with the WCAG 2.x formula (`contrastRatio` in `@omniop/ui`). `tokens.test.ts` fails the build if any text colour drops below 4.5:1, or the focus ring and control borders below 3:1.

#### Dark (default)

| Role | Hex | On background | On surface | Used for |
|---|---|---|---|---|
| Text | `#EDEDEB` | 16.88:1 | 15.70:1 | Body copy, headings |
| Muted text | `#A1A1A6` | 7.69:1 | 7.15:1 | Secondary copy, the second headline line |
| Faint text | `#808086` | 5.04:1 | 4.69:1 | Placeholders and hints only (not body copy) |
| Mint text | `#3DF2A9` | 13.64:1 | 12.68:1 | Links and highlights in text |
| Success text | `#3DF2A9` | 13.64:1 | 12.68:1 | Confirmations |
| Warning text | `#F5C04A` | 11.80:1 | 10.97:1 | Cautions |
| Danger text | `#FF7A70` | 7.79:1 | 7.25:1 | Errors |
| Info text | `#8AB8FF` | 9.78:1 | 9.09:1 | Neutral notices |
| Focus ring | `#3DF2A9` | 13.64:1 | 12.68:1 | Keyboard focus (non-text, needs 3:1) |
| Strong line | `#646469` | 3.36:1 | 3.13:1 | Control borders (non-text, needs 3:1) |
| Ink on mint (buttons) | `#0A0A0B` on `#3DF2A9` | 13.64:1 | | Primary action label |
| Text on selected | `#EDEDEB` on `#2A2A2E` | 12.19:1 | | Selected option in a switch |

Surfaces: background `#0A0A0B`, surface `#141416`, raised `#1C1C1F`, selected `#2A2A2E`, line `#26262A`. Mint for graphics: `#3DF2A9`.

#### Light

| Role | Hex | On background | On surface | Used for |
|---|---|---|---|---|
| Text | `#121214` | 17.43:1 | 18.71:1 | Body copy, headings |
| Muted text | `#55555B` | 6.90:1 | 7.40:1 | Secondary copy, the second headline line |
| Faint text | `#6E6E74` | 4.72:1 | 5.07:1 | Placeholders and hints only (not body copy) |
| Mint text | `#00764C` | 5.29:1 | 5.68:1 | Links and highlights in text |
| Success text | `#00764C` | 5.29:1 | 5.68:1 | Confirmations |
| Warning text | `#7A5000` | 6.58:1 | 7.06:1 | Cautions |
| Danger text | `#B42318` | 6.13:1 | 6.57:1 | Errors |
| Info text | `#2456D9` | 5.74:1 | 6.16:1 | Neutral notices |
| Focus ring | `#00764C` | 5.29:1 | 5.68:1 | Keyboard focus (non-text, needs 3:1) |
| Strong line | `#838389` | 3.51:1 | 3.77:1 | Control borders (non-text, needs 3:1) |
| Ink on mint (buttons) | `#0A0A0B` on `#00A66B` | 6.28:1 | | Primary action label |
| Text on selected | `#121214` on `#FFFFFF` | 18.71:1 | | Selected option in a switch |

Surfaces: background `#F7F7F4`, surface `#FFFFFF`, raised `#EFEFEA`, selected `#FFFFFF`, line `#E3E3DE`. Mint for graphics: `#00A66B`.

## Typography

Two families, both under the SIL Open Font License 1.1 and self-hosted through `next/font`:

- **Host Grotesk** for everything people read: interface, headings, the wordmark.
- **Fragment Mono** for labels and data: small uppercase tags (tracked 0.16em), numbers, IDs.

No third family.

| Token | Size | Use |
|---|---|---|
| `--o-text-display` | `clamp(2.5rem, min(6.2vw, 8.4svh), 4.75rem)` | The one big headline per screen; also shrinks on short windows |
| `--o-text-xl` | 1.625rem | Section headings |
| `--o-text-lg` | 1.25rem | Sub-headings |
| `--o-text-lede` | 1.0625rem | Intro paragraphs, the prompt |
| `--o-text-base` | 0.96875rem | Body |
| `--o-text-sm` | 0.84375rem | Secondary text, chips |
| `--o-text-label` | 0.6875rem | Mono labels |

Display type is medium weight, tracked −0.045em, line height 1.02. A two-tone headline (second line in muted text) carries the "before / after" of a thought. Headings track −0.03em and body −0.01em.

## Motion

**One signature motion per screen.** On the welcome screen it is the Focus entrance: the rings glide from concentric into place, the mint point pops in where they meet and, on a first visit with a mouse or trackpad, flies into the prompt and becomes its caret.

| Element | Starts | Lasts | Settles |
|---|---|---|---|
| Header | 0s | 0.8s | 0.8s |
| Rings glide | 0.12s, 0.32s | 1s | 1.32s |
| Headline lines (masked) | 0.30s, 0.45s | 1s | 1.45s |
| Intro paragraph | 0.6s | 0.9s | 1.5s |
| Prompt | 0.7s | 0.9s | 1.6s |
| Mint point pops | 0.85s | 0.55s | 1.4s |
| Facts strip | 0.9s | 0.7s | 1.6s |
| Caret flight | 1.0s | 0.52s | 1.52s |

- **First visit:** the full choreography, settled within 1.6s (enforced by an end-to-end test).
- **Return visits:** a 0.35s fade.
- **Reduced motion, or no JavaScript:** nothing moves. Colour fades, such as the focus border, are allowed.
- Everything is visible at rest; elements are hidden only through `animation-fill-mode`, so if animation never runs, nothing is missing.
- Never loop, never steal focus from someone already interacting, never autofocus on touch screens (that pops the keyboard unasked).
- Easing: `--o-ease-out` `cubic-bezier(0.16, 1, 0.3, 1)` for entrances, `--o-ease-spring` `cubic-bezier(0.34, 1.56, 0.64, 1)` for the mint point, `--o-ease-standard` for state changes. Durations: 150ms (hover, focus), 240ms, 400ms.

## Voice

Omniop sounds like a calm senior engineer who respects your time and your money.

- **Plain words first.** Technical depth is there when asked for, never as the opening.
- **Honest about what exists.** If something isn't built yet, say so and keep the person's work safe. The prompt says: "Saved on this device. Project planning opens in an upcoming preview build, and your description will be waiting here."
- **Specific beats impressive.** Numbers only with a source and date. No "revolutionary", "unleash", "supercharge" or "magic".
- **Neutral.** We recommend what fits, not who pays: no paid placements.
- **Kind with errors.** "Write a sentence or two first. Plain words are perfect." Not "Invalid input".

| Write | Not |
|---|---|
| Know how to build it before you build it. | The AI-powered future of app development. |
| Describe your idea in plain words. | Leverage our cutting-edge LLM pipeline. |
| Your data is never used for training. | We take privacy seriously. |

## Credits and licences

- Host Grotesk and Fragment Mono: SIL Open Font License 1.1 (`packages/brand/fonts/OFL.txt`).
- The welcome screen's structure is adapted from [Agent Wave](https://motionsites.ai/?prompt=agent-wave), a free design on MotionSites.
- The Focus mark, palette and motion are original to Omniop. Concept exploration: `docs/brand/concepts/`.
