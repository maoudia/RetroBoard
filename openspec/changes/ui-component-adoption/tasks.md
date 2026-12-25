# Tasks

## 1. Guards that only shrink

- [x] 1.1 Per-file baselines and tests for raw controls, primitive imports, z-index, breakpoints and local overrides in `design-tokens.test.ts`

## 2. z-index and tap-size tokens, documented breakpoints

- [x] 2.1 `--z-*` and `--tap` tokens, every literal z-index and every media width moved onto them, checked before and after at the moved widths

## 3. One IconButton

- [x] 3.1 One size scale and a 44 px touch area in `IconButton`; `.mini-btn`, `.hit`, `.ico-btn`, `.sheet-btn` and the header icon buttons use it

## 4. Button

- [x] 4.1 Every `<button class="btn">` is `Button` (dialogs, toolbar and vote bar, columns, notes and composer, poker, pages); the `.btn` look moves to `controls.css`; verify `pnpm test`, the layout and poker e2e
- [ ] 4.2 Link buttons (`NuxtLink class="btn"`, 23) and the labelled toolbar button `.icon-btn` (36) become forms of `Button`; the toolbar `fit()` follows

## 5. Choices, selects, menus

- [x] 5.1 `Segmented` replaces `.pick-seg` and `Select` the native `<select>` markup, both native elements (ADR-0055); `Toggle` is a native switch; verify `pnpm test`, the options and profile e2e
- [ ] 5.2 One menu: `Dropdown` and the unused Reka `Menu` and `Popover` (decide, then delete the loser)

## 6. Badges, chips, notices

- [x] 6.1 `Badge` replaces `.pill` and the count `.badge`, `Chip` the toggled filters; their CSS is deleted
- [ ] 6.2 One `NoticeHost` queue for the five fixed popups and the toast

## 7. Tokens

- [x] 7.1 `--fw-semi`, `--fw-bold` and `--ring`; every literal pill radius, weight, transition duration and focus ring uses a token; guards for the literals and for the lines of custom CSS

## 8. Dialogs

- [ ] 8.1 The three hand-made dialogs use `BaseDialog`; profile and options dialog density

## 9. Forms

- [ ] 9.1 `Field` and `TextField` for the 82 inputs and 9 textareas; raw checkboxes use `CheckPill`

## 10. Cards, lists, layout

- [ ] 10.1 `Card` for the 17 card rules
- [ ] 10.2 `Row` and `List` for the scoped `.row`, `.acts` and `.line`
- [ ] 10.3 `Stack`, `Cluster` and text utilities for the scoped `.hint`, `.lead`, `.small` and `.muted`

## 11. Landing

- [ ] 11.1 The landing's own controls are shared components
