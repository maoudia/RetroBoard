# Design

- **Application** `packages/application/src/estimation/decks.ts`: add `family('linear', 'peaks', ['1'..'10'], [INFO_CARD, SPLIT_CARD])` after `powers`; insert `'4d', '5d'` in `time`. The deck id type and the gallery strings (`apps/web/app/poker/strings.ts`) gain `linear`.
- **Hand layout**: 10 scale cards plus 2 special cards is within the existing "up to 14 scale cards wrap" rule; the time deck grows to 10 scale cards, also within it.
- **Older rooms** keep the cards written in their events; nothing migrates.

## Security and privacy

No change: decks travel in the encrypted room log.

## Open question

The owner wrote "1 2 3 5 6 7 8 etc": a linear 1 to 10 is assumed (4 is taken as a typo). If 4 must be absent or the scale must go beyond 10, only the preset data changes.
