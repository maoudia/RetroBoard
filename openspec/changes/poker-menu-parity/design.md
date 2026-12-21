# Design

- **App** (`apps/web/app/utils` or `apps/web/app/composables`): extract the board's overflow items into a shared list `sharedMenuItems(context)` returning `{ id, icon, labelKey, action, visible }`; the board toolbar and the poker toolbar both render it with `Dropdown`, the poker one appending its own items. The existing i18n keys are reused, so no word drifts.
- **Guard**: a unit test compares the shared item ids, icons and order between the two menus, so a later board item is either in the room or listed as board-only.

## Security and privacy

No change.
