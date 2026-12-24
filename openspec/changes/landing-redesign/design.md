# Design

Direction and screenshots (before and after): see the task report; summary here.

## Decisions

1. **The memorable thing is "what the server sees".** The hero board is the real product drawn with the sticky-note tokens; a toggle swaps the note text for ciphertext in `--f-mono`. The text is illustrative and `aria-hidden`; the control has `aria-pressed` and a sentence for assistive technology.
2. **Theme.** The landing applies the Studio theme (brand charter) in the visitor's variant: their light or dark setting, else the device's. It is applied on `<html>` like every page, so the shared components (locale switch, profile, join scanner) follow. Before the script runs, the prerendered page uses the same Studio values (`rgb()` in a `html:not([data-theme])` rule that stops applying once the theme is written), so there is no flash. No hex colour is written in the page.
3. **Hierarchy.** One screen, one filled button: Retro / Estimation choice and the call to action first, "Try it solo" as a text action, joining (link, code, QR) as a compact secondary row.
4. **Type.** Inter Variable only (bundled); headline sizes use `clamp()` as the design system allows. No new font.
5. **Motion.** CSS only, no new script; `prefers-reduced-motion: reduce` turns every animation off and the board is shown in its settled state.
6. **Breakpoints and targets.** Media queries use 600, 1024 and 1600 px; controls are at least `--tap` on touch and never under 24 px.
7. **Tests.** The per-width layout test of the cards becomes one check per device class; one compact check proves the primary action is in view on each class.
8. **Budget.** The bundle budget is a hard limit, so the page takes nothing new: the cards below the fold are drawn from lists, the stat tiles (already said by the three facts of the first screen) are gone, and icons come from the set the product already bundles (the page uses four fewer icons than before).
9. **No self-playing demo.** The server view changes only when the visitor asks for it: a timer that flips the board on its own was dropped to keep the page quiet and small.
