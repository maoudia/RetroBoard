# Design

## The component system

One table for every kind of element: the shared component, what it replaces, and where the migration stands (sizes as of 2026-12-25). A look is defined once, in `packages/ui` (`controls.css` for the classes the components share, the component's own style block otherwise); a screen composes components and adds layout only.

| Kind | Component | Replaces | Status |
|---|---|---|---|
| Control: labelled button | `Button` (`variant` primary, secondary, ghost; `danger`; `size` md, sm, touch; `block`) | `<button class="btn ...">`, 240 elements in 88 files | done (group 4) |
| Control: link that looks like a button | `NuxtLink class="btn"` for now | 23 links in 14 files | later: a link form of `Button` (4.2) |
| Control: icon only | `IconButton` (md 36, sm 30, 44 px touch area) | `.mini-btn`, `.ico-btn`, `.sheet-btn`, header icon buttons | done (group 3) |
| Control: labelled toolbar button | `.icon-btn` (icon over a label) | 36 uses in 13 files, the toolbar `fit()` and 12 local overrides | later: a `tool` form of `Button` (4.2) |
| Control: on and off | `Toggle` (through `ToggleSwitch`), a native switch button | 74 uses; Reka's Switch (5 kB gzip) | done |
| Control: exclusive choice | `Segmented` (`options`, `v-model`, `itemRole`) | `.pick-seg`, 28 hand-written rows in 13 files, the size picker, the mode and kind switches | done (group 5) |
| Input: choice in a list | `Select`, the native `<select>` with the `.field` look | 14 `<select>` in 13 files | done (group 5) |
| Input: text, area, checkbox | `.field`, `CheckPill` | 82 `<input>` in 47 files, 9 `<textarea>`, 7 raw checkboxes | later: `Field` and `TextField` (9.1) |
| Menu and popover | `Dropdown` (top layer, phone sheet, 23 uses) | `ui/Menu` and `ui/Popover` (Reka, unused, 34 kB gzip) | later: one menu, decided in 5.2 |
| Dialog | `BaseDialog` (34 uses) | hand-made `role="dialog"`: `PresenterWalk` (89 style lines), `GroupPanel` (115), `NoteZoom` (129) | later (8.1) |
| Notice | `ToastHost` | five fixed popups: `PhaseEndPopup` (52 lines), `WrapUpPopup` (62), `NameNudge` (38), `NameConflict` (28), `AttentionDigest` (31) | later: one `NoticeHost` queue (6.1) |
| Badge | `Badge` (tones neutral, soft, accent, success, danger, count) | `.pill` (16 uses), the count `.badge` (11), the "custom" labels of the agenda | done (group 6) |
| Chip | `Chip` (`on` for a chosen one) | the chips of the team switcher and the cluster panel; the dead chip of the profile dialog | done; four look-alikes stay (the composer's column tabs, the theme swatch, the deck look, the hidden-columns pill) |
| Card | `.card` | 17 card rules in 9 files (`NoteCard`, `GroupCard`, library and deck cards) | later: `Card` (10.1) |
| List and row | `.panel-row`, `.dd-item` | scoped `.row` (49 rules in 31 files), `.acts` (24 in 16), `.line` (34 in 12) | later: `Row` and `List` (10.2) |
| Layout | the screen classes of `data-screen` | scoped `.hint` (12 files), `.lead` (13), `.small` (25), `.muted` (9) | later: `Stack`, `Cluster` and text utilities (10.3) |
| Tokens | `--z-*`, `--tap*`, `--ibtn*`, `--ctl-*`, `--sp-*`, `--fs-*`, `--r-*`, `--dur-*`, `--fw-semi`, `--fw-bold`, `--ring` | 49 literal `999px`, 182 literal weights, 24 literal durations, 5 focus rings | done (group 7) |

## Decisions

- **Guards** extend `apps/web/test/design-tokens.test.ts`. Per-file counts live in `apps/web/test/ui-baselines.json`; a test fails when a file's count is above its baseline or a file is missing from it with a non-zero count. Lower a number when you remove a use, never raise it. Measures: raw controls, z-index literals, breakpoints, local overrides of shared classes, hand-written twins of a shared component, literals that have a token, and the lines of custom CSS (style blocks and global stylesheets).
- **Tokens**: `--z-sticky`, `--z-popover`, `--z-popup`, `--z-toast`, `--z-skip` in `base.css` (plus `--z-raised` for in-component stacking), `--tap` (44 px) and `--tap-min` (24 px) in `base.css`, `--ibtn` and `--ibtn-sm` in `packages/ui/src/tokens.css`; `--fw-semi` (600), `--fw-bold` (700) and `--ring` (the 3 px accent halo of a focused or open control) in `base.css`.
- **Breakpoints**: a media width maps to the nearest documented one, then is checked at the widths around the move (600 to 720 px in the toolbar). Container-specific widths that are not a screen class (a card, a dialog) use a container query or `min()` instead of a media query.
- **IconButton** keeps today's look: md is `--ctl-h` (36 px), sm is 30 px. On a coarse pointer its `::after` grows the hit area to `--tap`. `.mini-btn` and `.ico-btn` are deleted. `.icon-btn` (the labelled toolbar button) and `.hit` (an overlay that covers a stepper segment, not an icon button) stay until the toolbar moves to `Button` (task 4.2).
- **One look, one file**: `packages/ui/src/controls.css` holds the global classes of the shared controls (`.btn*`, `.chip`, `.pick-seg`, `.seg-rects`, `select.field`). `Button`, `Chip`, `Segmented` and `Select` render those classes (so a parent's scoped rule such as `.row .btn` and the tests that look for `.btn-primary` keep working) and carry no style of their own. `Badge` has its own scoped style because its tones are its own. The moved CSS is the same rules, character for character; nothing new was drawn.
- **Native where the platform has it** (ADR-0055): `Toggle`, `Select` and `Segmented` are a switch button, a `<select>` and a row of buttons. Reka stays behind `Menu` and `Popover`, which no production screen imports.
- **A parent styles the component's root, not its insides**: a scoped rule that reached into a shared component's buttons (`.pick-seg button`) moved into `controls.css` when it applied everywhere, and became `:deep(button)` when it was the screen's own.

## Security and privacy

No change.
