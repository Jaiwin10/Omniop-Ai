---
name: Omniop AI
description: The intelligence behind your AI stack.
colors:
  ink: "#0a0a0b"
  paper: "#ededeb"
  paper-light: "#f7f7f4"
  surface: "#141416"
  raised: "#1c1c1f"
  line: "#26262a"
  line-strong: "#646469"
  text-muted: "#a1a1a6"
  mint: "#3df2a9"
  mint-light-theme: "#00a66b"
  danger: "#ff7a70"
typography:
  display:
    fontFamily: "Host Grotesk, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, min(6.2vw, 8.4svh), 4.75rem)"
    fontWeight: 500
    letterSpacing: "-0.04em"
  page-title:
    fontFamily: "Host Grotesk, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Host Grotesk, system-ui, sans-serif"
    fontSize: "0.96875rem"
    letterSpacing: "-0.01em"
  wordmark:
    fontSize: "1.5rem"
  part-title:
    fontSize: "1.25rem"
    fontWeight: 500
  lede:
    fontSize: "1.0625rem"
  field:
    fontSize: "1rem"
  control:
    fontSize: "0.9375rem"
    fontWeight: 500
  small:
    fontSize: "0.875rem"
  caption:
    fontSize: "0.75rem"
  code:
    fontFamily: "Fragment Mono, ui-monospace, monospace"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "44px"
---

# Design System: Omniop AI

## Overview

Omniop reads like a well-set report: one column, clear headings, thin lines, real numbers. The home
page is the exception, on purpose. It opens on dark silk with the living Lens mark, then becomes the
same quiet page as everywhere else.

Hex values above are the dark theme. The light theme is a full equal; all values and their measured
contrast are in `packages/ui/src/tokens.css`, which is the source of truth. The mark, the wordmark and
the voice are in `docs/brand/README.md`.

## Colors

Monochrome plus mint.

**The One Mint Rule.** Mint marks the one thing a screen is for: its main button, the keyboard focus,
what is switched on, and in a chart the part to look at. Other buttons are neutral. Mint is never
decoration, a text colour for emphasis, or a gradient.

Text on mint is always ink.

## Typography

- **Host Grotesk** for everything people read.
- **Fragment Mono** for code and model ids only. Not for labels, prices or dates.
- Headings are medium weight, never bold, in sentence case, with more space above than below.
- Body lines stop at about 75 characters.

## Layout

- `.page` for reading and forms, `.page-wide` for tables. No page sets its own width.
- `.part` starts a new part of a long page: a thin line, space, a `.part-title`, an optional
  `.part-lede`.
- `.row` is one of several things in a list: a line above it, never a box around it.
- Wide tables scroll inside `ScrollBox`; the page itself never scrolls sideways.

## Elevation & Depth

Flat. A shadow only under things that float over the page: menus, the feedback window, the bar that
asks to confirm a plan.

## Shapes

8px corners on buttons and fields, 12px on the few boxes that remain: the home prompt, the drop area for
files, windows. 16px on the chat message box, the greeting bubble and the home page's frosted bar. Full circles only for avatars, switches and dots.

## Components

- **Buttons:** `.btn` with `.btn-primary` (one per screen, or per part of a long page), `.btn-plain`,
  `.btn-quiet`, `.btn-danger` or `.btn-icon`. 44px high.
- **Fields:** `.field` under a visible `.field-label`.
- **Tabs:** `.tabs` and `.tab`, a line under the open one.
- **Messages about the page:** `.notice`, a quiet fill without a border.
- **Icons:** the line icons in `apps/web/components/icons.tsx`. No emoji or typed symbols as icons.
- **Chat message box:** mint edge, and a soft glow while it is in use. The founder asked for it; it is
  the only glow in the app.

## Do's and Don'ts

### Do:
- **Do** separate things with space first, then a thin line, then (rarely) a box.
- **Do** right-align numbers people compare, with `tabular-nums`.
- **Do** give each screen at most one signature motion, and show everything at rest with reduced motion.

### Don't:
- **Don't** put a small label above a heading, or number steps 01, 02, 03.
- **Don't** put cards in cards, or make a row of equal boxes with icon, heading and text.
- **Don't** use pills for status. Say it in words; colour only what needs action.
- **Don't** colour key words in a sentence, use gradient text, or put a coloured bar beside a box.
- **Don't** lift or grow things on hover, or let them bounce.
