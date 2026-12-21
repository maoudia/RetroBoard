# Proposal

## Why

Owner feedback (2026-12-21): choosing a theme in a poker room does not apply until the page is reloaded (F5), and the theme choice does not look or behave like the board's, in simple and in advanced mode. The `themes` spec already says a poker room's theme is chosen by its moderator and "applied to every participant", so the reload is a defect against an accepted requirement, and the different picker breaks "A poker room keeps the product's design language".

## What Changes

- **Live apply.** A theme picked by the moderator applies at once on the moderator's screen and on every participant's screen, with no reload; the light/dark variant switch also applies at once.
- **Same picker.** The poker start page and the room options use the board's `ThemePicker` (the same tiles, preview, names and animation choice), in simple mode and in advanced mode, as `ui-modes` already requires for boards ("Themes in simple mode").
- What already works: the theme is written into the room, participants can only switch the variant, and the landing page keeps the product design.

Out of scope: new themes, per-participant themes (forbidden: the board theme is imposed).

Bounded contexts: Estimation (room settings), presentation layer only. No new event; no free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `themes`: a room theme change applies without reload.
- `ui-modes`: the poker set-up surfaces offer the board's theme picker in both modes.
