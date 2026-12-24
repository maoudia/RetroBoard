# Tasks

## 1. Tokens and first screen

- [ ] 1.1 Landing on the Studio theme tokens in light and dark (no forced colour scheme, no hex, radii from `--r-*`); marketing exemption removed from `design-tokens.test.ts`; verify `pnpm --filter @retroboard/web test` and axe on the landing
- [ ] 1.2 New hero: headline, sentence, three facts, Retro / Estimation choice, one call to action in view on phone, tablet and desktop; join as a secondary row; verify the e2e check per device class
- [ ] 1.3 "What the server sees" toggle on the hero board, motion explained and off under reduced motion; verify unit test and reduced-motion e2e

## 2. Sections

- [ ] 2.1 Facts strip, features, themes, walkthrough, privacy, open code, community, final call and footer restyled with the tokens; anchors and routes kept; verify the landing specs and the layout check per device class

## 3. Documents

- [ ] 3.1 `docs/design-system.md` (marketing pages no longer exempt), user guide screenshots if the landing appears in them, spec delta archived on merge; verify `pnpm verify`
