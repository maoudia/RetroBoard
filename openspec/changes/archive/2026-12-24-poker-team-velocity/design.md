# Design

## Where things live

- **Domain** (`packages/domain/src/estimation`): `Velocity = { pointsPerDay: number; enabled: boolean }`, `DEFAULT_VELOCITY = { pointsPerDay: 1, enabled: true }`, `pointsToDays(points, velocity): number | undefined` (rounded to one decimal; undefined when disabled or the value is not a number), `isNumericDeck(cards)`. A `room.velocity.set` command folded like the room's theme command (moderator only, last write wins by hybrid clock, ignored from non-moderators).
- **Application** (`packages/application/src/estimation`): the room view model adds `daysFor(value)`; the team record gets an optional `velocity` (absent = default).
- **Adapters / app**: a `Velocity` field (number input with step 0.1 plus a `ToggleSwitch`) in the room options and on the team page, both shared components; the results panel and the estimate badge show the days line.

## Defaults and older data

An older room or team without a velocity reads `DEFAULT_VELOCITY`, so the feature is on everywhere. An older client ignores the unknown command and keeps forwarding it (same rule as the theme command).

## Security and privacy

The velocity travels inside the encrypted room log; the relay sees one more opaque message of ordinary size. The team value stays in the sealed workspace and the encrypted vault.

## Alternatives

- Hours instead of days: rejected, the owner asked for workdays; the time deck already covers hours.
- Velocity per person: rejected, the ask is the team's global velocity.
