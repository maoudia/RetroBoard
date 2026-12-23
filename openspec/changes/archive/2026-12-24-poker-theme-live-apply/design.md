# Design

- **Cause to confirm first** (task 1.1): the room page most likely reads the theme once at mount (or from the device default) instead of from the folded room state, so a later `room.theme` event changes the state but not the `<html>` theme attributes. The fix is one reactive source: the active theme is a computed of the room's folded theme, falling back to the device default, applied by the same composable boards use.
- **App only** (`apps/web/app/pages/poker`, `apps/web/app/poker`, `apps/web/app/components/ThemePicker.vue`): the poker start page and room options render `ThemePicker` with the board's props; any poker-only theme control is deleted.
- **CSP**: theme switching changes token attributes only, no inline style; nothing new.

## Security and privacy

No change: the theme travels in the encrypted room log as today.
