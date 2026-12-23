## ADDED Requirements

### Requirement: Shared components are adopted, and the drift only shrinks
The design-token tests SHALL count, per file, the raw `<button>`, `<select>` and checkbox controls, the literal `z-index` values, the media widths other than 600, 1024, 1600 and 2400 px, and the scoped rules that restyle `.btn`, `.icon-btn`, `.mini-btn`, `.chip` or `.badge`, and SHALL fail when a count is above its baseline.

#### Scenario: A new raw control
- **WHEN** a component gains a raw `<select>` above its baseline
- **THEN** the design-token test fails and names the file

#### Scenario: A literal z-index
- **WHEN** a component declares `z-index: 60` instead of a `--z-*` token
- **THEN** the design-token test fails

#### Scenario: A free-form breakpoint
- **WHEN** a component declares `@media (max-width: 720px)`
- **THEN** the design-token test fails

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
