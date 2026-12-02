# Slice 1: Brand System & Welcome Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Omniop's chosen identity (**A · Focus**) as production assets and design tokens, and a welcome screen whose entrance, prompt and suggestions really work.

**Architecture:** `@omniop/brand` owns the mark geometry (pure, tested) and renders every SVG; a generator script writes asset files (SVG, PNG via Chromium, ICO, outlined wordmark). `@omniop/ui` owns design tokens (CSS variables + a TS mirror kept in parity by a test) and WCAG contrast checks. The web app uses Tailwind 4 on those tokens, `next/font` (self-hosted Host Grotesk + Fragment Mono), a no-flash theme script, a message catalog, and client components for the entrance and composer.

**Tech Stack:** Next.js 16.4.6 · React 19.3.1 · Tailwind 4.3.5 (`@tailwindcss/postcss`) · fontkit 3.0.0 · Vitest 5.1.2 + jsdom 31.0.1 + Testing Library (react 16.3.3, user-event 14.6.14) · Playwright 1.63.0 + @axe-core/playwright 4.14.1

**Spec:** `docs/superpowers/specs/2026-12-02-omniop-private-beta-design.md` §6 (experience principles, entry & welcome), §7.7 (i18n), directive §16.4 (entrance), §17 (brand). Concept: `docs/brand/concepts/` (A · Focus).

## Global Constraints
- Brand: Focus mark = circles internally tangent at one point at 45° up-right; full mark radii 27/18/9, stroke 3.6, dot r 4.4; glyph (≤32px) radii 24/11, stroke 7, dot r 7; viewBox 64.
- Palette (dark / light): Ink `#0A0A0B` / `#F7F7F4`; Surface `#141416` / `#FFFFFF`; Paper `#EDEDEB` / `#121214`; Mint `#3DF2A9` / `#00A66B` (graphics), mint text on light `#00764C`.
- Typefaces: Host Grotesk (all UI and display) + Fragment Mono (labels, data). No third family.
- Taste rules: one signature motion per screen; monochrome + one accent; no purple gradients or glow orbs; `prefers-reduced-motion` respected; rest states always visible (hiding only via `animation-fill-mode: both`).
- Entrance: first visit ≤ 1.6 s full choreography; return visits ≤ 400 ms; reduced motion → none.
- Accessibility: WCAG 2.2 AA contrast; keyboard reachable; visible focus; tap targets ≥ 44px; no serious/critical axe violations.
- Copy is plain language; every user-facing string lives in `apps/web/lib/i18n/en.ts`.
- No dead buttons: features that do not exist yet are not shown as working; the prompt submit gives an honest status and keeps the draft.
- Dark is the default theme; the choice persists; no flash of the wrong theme.

## Review Focus
1. **Storage blocked** (private mode, disabled site data) → theme, entrance and draft still work without errors (tests with throwing `localStorage` in T4–T6).
2. **Reduced motion** → no animation, everything visible, prompt still usable (T5 unit + e2e).
3. **Touch devices** → no autofocus (no surprise keyboard), tap targets ≥ 44px (T5 logic test, T7 e2e).
4. **Very long prompt** → textarea grows to a max height then scrolls; layout intact; draft persists (T6).
5. **Wrong theme flash** → the stored theme applies before first paint (T4 e2e).

---

### Task 1: Mark geometry and SVG rendering (`@omniop/brand`)
**Files:** `packages/brand/{package.json,tsconfig.json}`, `src/geometry.ts`, `src/svg.ts`, `src/palette.ts`, `src/index.ts`; tests `src/geometry.test.ts`, `src/svg.test.ts`
**Produces:** `focusGeometry(variant: 'mark' | 'glyph'): { circles: { cx: number; cy: number; r: number }[]; strokeWidth: number; dot: { cx: number; cy: number; r: number } }`; `BRAND` palette constant; `markSvg(options: { variant?: 'mark'|'glyph'; stroke: string; accent: string; title?: string }): string`; `appIconSvg(): string`.
- [ ] Failing tests: every circle is internally tangent to the outer circle at the dot centre (|outer centre − circle centre| = R − r within 1e-9, and the dot lies on all circles); variant radii as in Global Constraints; all geometry fits the 64 viewBox; SVG output contains `viewBox="0 0 64 64"`, one `<circle>` per shape, a `<title>` when given, and no NaN.
- [ ] Implement, verify, commit and push.

### Task 2: Asset generator
**Files:** `packages/brand/src/ico.ts` (+ test), `packages/brand/scripts/generate.ts`, `packages/brand/fonts/` (Host Grotesk 500 static TTF + OFL.txt), outputs in `docs/brand/assets/` and `apps/web/app/{icon.svg,apple-icon.png,favicon.ico}`
**Produces:** `buildIco(images: { size: number; png: Uint8Array }[]): Uint8Array`.
- [ ] Failing test: ICO header (reserved 0, type 1, count), directory entries (width byte 0 for 256), offsets pointing at each PNG.
- [ ] Generator writes: mark (dark/light/mono), glyph (dark/light), app icon SVG, PNGs (16, 32, 180, 192, 512, 1024) rasterized with Playwright Chromium, `favicon.ico` (16+32), outlined wordmark and horizontal lockup SVGs from the TTF via fontkit (kerning applied).
- [ ] Run it; open the PNGs and look at them; commit and push.

### Task 3: Design tokens and contrast (`@omniop/ui`)
**Files:** `packages/ui/{package.json,tsconfig.json}`, `src/tokens.css`, `src/tokens.ts`, `src/contrast.ts`, `src/index.ts`; tests `src/contrast.test.ts`, `src/tokens.test.ts`
**Produces:** `contrastRatio(a: string, b: string): number`; `tokens: { dark: ThemeTokens; light: ThemeTokens }`.
- [ ] Failing tests: `contrastRatio('#000','#fff') === 21`; text, muted text and accent-text pairs ≥ 4.5 on background and surface in both themes; faint text ≥ 3; focus ring ≥ 3; every TS token equals the CSS variable of the same name (parse `tokens.css`).
- [ ] Implement (semantic colours, type scale, spacing, radii, motion durations/easings), verify, commit and push.

### Task 4: Web foundation
**Files:** `apps/web/postcss.config.mjs`, `app/globals.css`, `app/layout.tsx`, `lib/theme.ts` (+ test), `lib/i18n/en.ts`, `components/site-header.tsx`, `components/theme-toggle.tsx`, `app/status/page.tsx` (system status moves here); root `vitest.config.ts` gains a `ui` project (jsdom) for `*.test.tsx`; smoke e2e points at `/status`.
**Produces:** `resolveTheme(stored: string | null): 'dark' | 'light'`; `THEME_INIT_SCRIPT: string`; `readStorage(key)` / `writeStorage(key, value)` helpers that never throw.
- [ ] Failing tests: `resolveTheme` defaults to dark and ignores junk; storage helpers swallow `SecurityError`; theme toggle flips `data-theme`, updates its accessible name and persists (Testing Library); e2e: a stored light theme is applied on the very first paint.
- [ ] Implement, verify (unit, typecheck, build, e2e), commit and push.

### Task 5: Focus mark and entrance choreography
**Files:** `components/brand/focus-mark.tsx` (+ test), `lib/entrance.ts` (+ test), `app/entrance.css`
**Produces:** `entranceMode(input: { visitedBefore: boolean; reducedMotion: boolean }): 'full' | 'brief' | 'none'`; `shouldAutofocus(input: { finePointer: boolean }): boolean`; `<FocusMark variant? title? animate?: 'full' | 'brief' | 'none' />`.
- [ ] Failing tests: mode table (first visit → full, return → brief, reduced motion → none regardless); autofocus only for fine pointers; FocusMark renders the geometry from `@omniop/brand` with an accessible name and exposes `data-entrance`.
- [ ] Implement CSS choreography (MotionSites fail-safe pattern; circles glide, mint point pops, the point flies into the prompt as the caret on full entrance), verify unit + e2e (`data-entrance` full then brief on reload; reduced motion none; no stray flight element), commit and push.

### Task 6: Welcome screen and composer
**Files:** `components/welcome/welcome.tsx`, `components/welcome/composer.tsx` (+ test), `lib/draft.ts` (+ test), `app/page.tsx`
**Produces:** `useDraft(key: string): [string, (value: string) => void]`; `<Composer />`.
- [ ] Failing tests: draft restores after remount and survives throwing storage; mode switch changes placeholder and suggestions; a suggestion fills the prompt and focuses it; Enter submits, Shift+Enter adds a line; empty submit is blocked with a hint; submit shows an honest status in a live region and keeps the draft; textarea caps its height.
- [ ] Implement (Agent Wave structure adapted: header, bottom-centred hero with masked headline lines, prompt instead of buttons, quiet facts strip), verify unit + e2e (draft persists across reload; chip fills prompt), commit and push.

### Task 7: Quality pass and brand guidelines
**Files:** `tests/e2e/welcome.spec.ts`, `docs/brand/README.md`, state docs
- [ ] e2e: axe scan (no serious/critical) in both themes; no horizontal overflow at 390/768/1440; tap targets ≥ 44px on mobile.
- [ ] Screenshots at phone/tablet/desktop × dark/light reviewed against `references/review.md`; fix blocking issues and the two weakest scores.
- [ ] Brand guidelines (logo usage, clear space, minimum sizes, colours with measured contrast, type, motion, voice); update PROJECT_STATE, TEST_STATUS, KNOWN_ISSUES; CI green; merge to `main`.
