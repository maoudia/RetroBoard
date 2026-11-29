# Genre themes: intellectual property checklist

Rule of the change `themes-pop-culture`: a theme evokes a genre, never a specific work. Every pull request that adds a theme copies this checklist into its body, completed.

## Allowed

Colours, eras, materials and generic motifs (stars, orbits, sails, anchors, compasses, wands, checkered flags), original CSS and inline SVG drawn for the project, theme names that are plain English words.

## Forbidden

Titles or character names, logos or emblems, distinctive costumes or ships, quotes and catchphrases, soundtrack motifs, fonts that imitate a franchise logo, recognisable designs of an existing work.

## Checklist (per theme)

- [ ] Name is a generic English word and appears in no title, character or place of an existing work.
- [ ] Texts (fr and en: tagline, hero, empty column, private hint, template) contain no title, name, quote or catchphrase.
- [ ] Palette, ambient effect, texture and celebration are original (no copied logo, emblem or silhouette).
- [ ] Fonts are bundled `@fontsource` packages under SIL OFL 1.1 (`packages/themes/test/themes.test.ts` checks the license field) and do not imitate a franchise logo.
- [ ] Name searched in the EUIPO (TMview) and USPTO (TESS replacement search) databases for the classes software and entertainment; result noted in the pull request.
- [ ] Contrast tests pass in light and dark (`pnpm --filter @retroboard/themes exec vitest run`) and the axe run is clean.

The unit test `never names a franchise...` is a safety net for the most obvious names, not a replacement for the manual search.

## Trademark searches

Manual step by the owner: the agent cannot query the registers from the build environment. Record the date and the result of each search in the pull request of the theme.

| Theme | EUIPO | USPTO | Date |
|---|---|---|---|
| Galactic | to do (owner) | to do (owner) | |
| Buccaneer | to do (owner) | to do (owner) | |
| Spellbook | to do (owner) | to do (owner) | |
| Night Race | to do (owner) | to do (owner) | |
| Pocket Critters | to do (owner) | to do (owner) | |
| Studio Lamp | to do (owner) | to do (owner) | |
| Kingdoms | to do (owner) | to do (owner) | |
| Neon City | to do (owner) | to do (owner) | |

## Genre popularity in 2026

Checked on 2026-11-29 (task 1.1). Honest summary: public sources measure broad game genres, not the eight moods of this change, so the list below rests on the proposal and these signals only.

- Action-adventure leads one retailer's Q1 2026 sales, ahead of RPG and survival (GAMIVO analysis: [GlobeNewswire, 2026-04-03](https://www.globenewswire.com/news-release/2026/04/03/3268097/0/en/GAMIVO-Unveils-Analysis-on-2026-s-Most-Popular-Video-Game-Genres.html)). This supports adventure moods (Buccaneer, Kingdoms, Spellbook); it is one shop's data, not the industry.
- Action, RPG and shooter lead on PC and console, puzzle and casual on mobile ([Goomba Stomp, 2026](https://goombastomp.com/gaming-genres-to-dominate-in-2026/)). RPG backs Spellbook and Kingdoms.
- Game adaptations rank among the top 10 grossing films of each of the last three years ([Game Informer, 2026-08-25](https://gameinformer.com/feature/2026/08/25/multimedia-maturation)): creature, racing and open-world moods stay familiar to a wide audience.
- No 2026 figure was found for space opera, racing, creature collecting or animation as genres. They stay on the list for variety of mood (dark, light, warm, playful), not on measured popularity.

Owner decision: the owner picks the final list. The eight genres of the proposal ship as one set; a theme the owner drops is removed in a later change. The approval is recorded as a comment on the pull request.
