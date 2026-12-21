# Design

- **App** (`NoteZoom` component, `useNoteZoom`): a FLIP transition: measure the note's rect and the card's final rect, apply the inverse transform through a CSS custom property set by a constant class plus the Web Animations API (`element.animate`), which the strict CSP allows (no inline `style` attribute, no `eval`). Duration and easing come from the existing motion tokens.
- **Zoom level**: a `transition` on the scale custom property of the board's note zoom, disabled under `prefers-reduced-motion`.
- **Performance**: transform and opacity only; checked with the existing 60-note long-task test.

## Security and privacy

No change.

## Open question

"Zoom feature" is read as the note zoom and the zoom level; if the owner meant only one, the other task group is dropped.
