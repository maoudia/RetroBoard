# Design

- **App only** (`apps/web/app/components/poker/*` table and seat components): the stage is a CSS grid with a central table area; seats are assigned to sides by a small pure function `seatSides(count, viewport)` in `apps/web/app/poker` (unit tested) that returns grid positions keeping the DOM in join order. No inline style: positions are classes or constant `:style` bindings, as the CSP rule allows.
- **Phone**: two columns of seats beside a narrow table, seat size from the existing 96/80/64 px scale; beyond 8 seats the extra seats sit on the top edge, beyond 14 the seat size drops one step.
- **Shadows and radii** come from tokens (`--r-*`, theme elevation), so the table follows the room's theme.

## Security and privacy

No change.

## Alternatives

- Keep the oval on large screens and a rectangle on phones: rejected, two layouts to maintain and the owner asked for a rectangle.
