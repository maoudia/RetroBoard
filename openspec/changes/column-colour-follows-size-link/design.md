# Design

- **App** (`apps/web/app/components/ColumnMenu.vue`): `colourAll(color)` reads the link state already used for sizes; when on, it targets every visible column's ideas. To keep the file under budget, the id selection moves to a pure helper `ideasToRecolour(notes, columnIds, color)` in `apps/web/app/utils` (unit tested).
- No new command: the existing `recolorNote` per idea, so older clients follow.

## Security and privacy

No change: colours travel in the encrypted log; the relay sees the same opaque events as a column-by-column recolour.
