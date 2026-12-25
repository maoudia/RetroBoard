---
status: proposed
date: 2026-12-25
decision-makers: Moncef Aoudia
---

# Select, segmented choice and switch are native elements

## Context and Problem Statement

ADR-0047 chose Reka UI as the behaviour layer of `packages/ui`, with `Select` built on its dropdown menu and `Segmented` on its radio group. The owner asked (2026-12-25) for the app to use those shared components everywhere, to cut custom CSS (change `ui-component-adoption`). The bundle budget (`scripts/check-bundle-size.mjs`) had 0.2 kB of headroom, and measured on the current Reka version the dropdown menu behind `Select` costs 34 kB gzip, the radio group behind `Segmented` 12 kB and the switch behind `Toggle` 5 kB. Adopting them as they were would have broken the budget by an order of magnitude. Which implementation do the shared controls use?

## Decision Drivers

* The bundle budget is a hard check and no lane may raise it
* A phone should show its own picker for a choice in a list, and the keyboard should work as on every other page
* The existing tests and end-to-end specs address the native elements (`selectOption`, `aria-pressed`, `aria-checked`, `data-state`)
* The public API of the components stays what ADR-0047 defined (`options` and `v-model`), so a later change of implementation costs the screens nothing

## Considered Options

* Keep Reka for `Select`, `Segmented` and `Toggle`, and raise the budget
* Keep the hand-written markup on the screens (no adoption)
* Make the three components native elements with the same API

## Decision Outcome

Chosen option: "Make the three components native elements with the same API", because the platform already provides what Reka is there to provide for these three controls, at no bytes.

* `Select` is the native `<select>` with the `select.field` look (a phone shows its picker). A placeholder is a disabled first option.
* `Segmented` is a group of buttons with `aria-pressed` (or `radio` and `menuitemradio` roles when asked).
* `Toggle` is a button with `role="switch"`, `aria-checked` and `data-state`, the same attributes Reka rendered.
* Reka stays behind `Menu` and `Popover`, which no production screen imports yet (a menu and a popover need positioning, focus management and dismissal that the platform does not give cheaply). `Dropdown` remains the app's menu until the change decides between the two (task 5.2). The rule "pages never import `reka-ui`" of ADR-0047 stands.

### Consequences

* Good, because the production bundle drops from 615.8 to under 614 kB while 240 buttons, 28 choice rows, 14 selects and 27 badges move onto the shared components
* Good, because the controls are the platform's own: a phone picker for a select, Space and Enter for a switch, no focus-management code to keep in step with a library
* Bad, because the catalogue's menus and popovers still show a Reka look the app does not use
* Bad, because a future custom dropdown list for `Select` (icons in options, search) needs a second component, not an option of this one

## More Information

Partly supersedes ADR-0047 (it stays accepted for its other rules; the maintainers accept this one when they merge the pull request): the parts that name Reka as the base of `Select`, `Segmented` and `Toggle`. Change: `openspec/changes/ui-component-adoption`. Sizes: esbuild bundle of the named Reka exports, gzip level 9, 2026-12-25.
