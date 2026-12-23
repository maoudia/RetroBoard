# Tasks

## 1. Domain and application

- [x] 1.1 `Velocity`, `DEFAULT_VELOCITY`, `pointsToDays`, `isNumericDeck` and the moderator-only `room.velocity.set` fold in `packages/domain/src/estimation`; the room view model `daysFor`; the optional team `velocity`; verify unit tests (rounding, bounds, non-numeric decks, non-moderator ignored, older room defaults)

## 2. Room and team UI

- [x] 2.1 Velocity field and switch in the room options and on the team page with shared components, days line in the results and the estimate badge, fr and en keys; verify an e2e (set 1.7, agree on 8, second participant sees about 4.7 days; T-shirt shows none), axe, the pseudo-locale check and `pnpm verify`

## 3. Guide

- [x] 3.1 Guide step on the velocity in the poker chapter (fr and en), regenerate with `pnpm docs:tour && pnpm docs:guide`; verify `pnpm docs:check`
