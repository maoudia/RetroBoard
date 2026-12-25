## ADDED Requirements

### Requirement: Shared components are adopted, and the drift only shrinks
The design-token tests SHALL fail when, in any file, the count of raw controls, hand-written twins of a shared component, literal z-index values, off-scale media widths, literals that have a token, local overrides of shared button, chip and badge classes, or lines of custom CSS is above its baseline in `ui-baselines.json`. A baseline SHALL only go down.

#### Scenario: A new raw control
- **WHEN** a component gains a raw `<select>` above its baseline
- **THEN** the design-token test fails and names the file

#### Scenario: A hand-written button
- **WHEN** a component declares `<button class="btn btn-primary">`
- **THEN** the design-token test fails and asks for `Button`

#### Scenario: A literal z-index
- **WHEN** a component declares `z-index: 60` instead of a `--z-*` token
- **THEN** the design-token test fails

#### Scenario: A free-form breakpoint
- **WHEN** a component declares `@media (max-width: 720px)`
- **THEN** the design-token test fails

#### Scenario: A literal that has a token
- **WHEN** a component declares `border-radius: 999px` or `font-weight: 600`
- **THEN** the design-token test fails and asks for `var(--r-pill)` or `var(--fw-semi)`

#### Scenario: More custom CSS
- **WHEN** a component's style block grows above its baseline
- **THEN** the design-token test fails and names the file

### Requirement: Buttons, choices, selects, badges and chips are the shared components
A labelled button SHALL be `Button`, a short exclusive choice SHALL be `Segmented`, a choice in a list SHALL be `Select`, a status or count SHALL be `Badge` and a toggled filter SHALL be `Chip`. Each SHALL look as the hand-written control it replaced, keep its accessible name and its test identifiers, and take its whole look from `packages/ui`.

#### Scenario: A confirm dialog
- **WHEN** Alice opens a confirmation of a destructive action
- **THEN** its confirm button is a `Button` with the danger look, its cancel button is a ghost `Button`, and both keep their test identifiers

#### Scenario: A pressed choice
- **WHEN** Alice picks "Compact" in the density choice of her profile
- **THEN** the choice marks "Compact" as pressed with `aria-pressed` and the page keeps its layout

#### Scenario: A phone list
- **WHEN** Alice opens the author filter on a phone
- **THEN** the platform's own picker opens, because `Select` is the native `<select>`

### Requirement: One icon button
Every icon-only button SHALL be the shared `IconButton` with the md or sm size, and on a coarse pointer its touch area SHALL be at least 44 px square without changing its look.

#### Scenario: Touch area
- **WHEN** Alice opens a board on a 360 px touch screen
- **THEN** every icon button answers to a 44 px square

### Requirement: Layout switches at the documented widths
Layout and menu switches SHALL happen at 600, 1024, 1600 and 2400 px only, so the toolbar and the phone sheet change form at the same width.

#### Scenario: A tablet portrait width
- **WHEN** the window is 650 px wide
- **THEN** the toolbar and the menus are both in their tablet form
