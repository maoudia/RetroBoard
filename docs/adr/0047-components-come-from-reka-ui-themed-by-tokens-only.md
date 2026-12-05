---
status: accepted
date: 2026-12-05
decision-makers: Moncef Aoudia
---

# Components come from Reka UI, themed by tokens only

## Context and Problem Statement

Themes make the product rich, but components have no shared base: each screen styles its own buttons, toggles and dropdowns, and some dropdowns do not show that they are dropdowns. The owner asked (2026-10-29, 2026-10-30) for a design system that is not built from scratch: start from the best and most mature library for Nuxt 4, theme it with our tokens, and evaluate the Hallmark design skill. Which base library gives the primitives (Button, Toggle, Segmented, Badge, Select/Dropdown, Menu, Popover, Dialog) without breaking the strict CSP, the bundle budget or the themes? See the change `design-system-components`.

## Decision Drivers

* Strict CSP (`style-src 'self'` plus build-time hashes, no `unsafe-inline`): a component that injects a `<style>` element at runtime is a violation (hard rule of `AGENTS.md`)
* Bundle budget (`scripts/check-bundle-size.mjs`, counts every chunk, already close to its ceiling): a base library must cost tens of kB, not hundreds
* Themes are token sets only (`docs/design-system.md`): the library must take its whole look from our CSS variables, with no second token system to keep in sync
* Accessibility and keyboard operation out of the box (focus management, roving focus, `aria-*`), because the owner wants explicit, keyboard-friendly dropdowns
* Permissive licence (ADR-0040) and a release cadence a one-person project can follow

## Considered Options

* Nuxt UI v4 (MIT, Reka UI + Tailwind CSS 4)
* Reka UI alone (MIT, headless Vue primitives), styled with our CSS and tokens
* PrimeVue 4 in unstyled mode
* Keep hand-written components (status quo)

## Decision Outcome

Chosen option: "Reka UI alone", because it is the behaviour layer that Nuxt UI itself is built on, it is the only candidate that passed the CSP probe with zero violations for the components we need, it is the smallest, and it lets the tokens of `packages/themes` stay the only styling source.

Spike (2026-12-05): one Dropdown and one Dialog per library, built with Vite 6 and Vue 3.5, served with `default-src 'none'; script-src 'self'; style-src 'self'`, opened by keyboard in Chromium (Playwright), then checked with axe-core 4.14. The measurements:

| Candidate | JS gzip | CSS gzip | CSP violations at runtime | Keyboard | axe on the component |
| --- | --- | --- | --- | --- | --- |
| Reka UI, `DropdownMenu` + `Dialog` | 62.4 kB | 0 (ours) | 0 | opens, arrows, enter | none |
| Reka UI, `Select` + `Dialog` | 64.5 kB | 0 (ours) | 1 (`SelectViewport` injects a `<style>` element for its scrollbar) | opens, arrows, enter | none |
| Nuxt UI v4.13, `Select` + `Modal` | 111.7 kB | 37.3 kB | 12 (inline `<style>` elements, and `connect-src` for icon loading) | opens, arrows, enter | none |
| PrimeVue 5, unstyled `Select` + `Dialog` | 100.2 kB | 0 (ours) | 5 (`<style>` elements and style attributes injected by the core) | opens, arrows, enter | landmark and heading findings on the bare page; the dialog did not open from the probe |

The page-level axe findings (`document-title`, `html-has-lang`, landmarks) come from the bare spike page, not from the components. Numbers are one run of one build, so read the order of magnitude, not the last digit. Reka's cost is shared: the site pays it once, and tree shaking leaves only the primitives we import.

Rules:

* **Reka UI is the behaviour base**, used only inside `packages/ui` primitives. Pages and feature components import our primitives, never `reka-ui` (a dependency-cruiser rule enforces it in group 2.1).
* **Select is built on `DropdownMenu` radio items or `Listbox`, not on Reka's `SelectViewport`**, which injects a `<style>` element and breaks the CSP. The explicit chevron and the current value are ours. If Reka fixes this, revisit.
* **Tokens, not Tailwind.** No Tailwind, no utility CSS and no second token system: primitives use the `--bg --surface --accent --fs-* --r-* --sp-*` tokens of `docs/design-system.md`. Themes stay token sets (change task 3.3).
* **Nuxt UI is not adopted**: it is the same behaviour layer plus Tailwind and a runtime theme, which costs about 3x the bytes and fails the CSP probe. PrimeVue unstyled needs a pass-through object per component and still injects styles. Both can be reconsidered if the budget or the CSP rules change.
* **Hallmark** (usehallmark.com, `nutlope/hallmark`, MIT) is a design skill for coding agents that generates themed pages and lints them, not a component library. It runs on the author's machine, needs no runtime dependency and sends nothing from the product, so there is no licence, cost, offline or CSP impact. It is not adopted as a dependency: its generated pages and its fifty themes do not map to our token set, and our own `docs/design-system.md` plus `apps/web/test/design-tokens.test.ts` already enforce the rules it is meant to give. An agent may use it as a reviewer of a new landing page; nothing in the product depends on it.

### Consequences

* Good, because every primitive gets focus management, roving focus, typeahead and `aria-*` from a maintained library instead of hand-written code
* Good, because the theme contract stays one set of CSS variables, and the bundle grows by about 60 kB gzip at most before tree shaking and lazy chunks
* Good, because the CSP is unchanged and the e2e guard test (no console error) keeps it that way
* Bad, because the budget in `scripts/check-bundle-size.mjs` will need a justified raise in group 2.1 when `reka-ui` enters the entry
* Bad, because one Reka component (`Select`) cannot be used as is; the Dropdown wraps `DropdownMenu` instead
* Bad, because we own the CSS of every primitive (no ready-made look), which is what the owner asked for

## More Information

* Change: `openspec/changes/design-system-components` (tasks 1.1 and 1.2)
* Reka UI: <https://reka-ui.com> (MIT); Nuxt UI: <https://ui.nuxt.com> (MIT); PrimeVue: <https://primevue.org>; Hallmark: <https://usehallmark.com>
* Related: ADR-0040 (licences), `docs/design-system.md`
* Revisit when Reka UI changes the way `SelectViewport` styles itself, or when the bundle budget is restructured (quality-gates-v2).
