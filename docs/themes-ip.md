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

## Genre popularity in 2026

To be written with cited sources before the owner picks the final list (task 1.1). The current eight genres come from the proposal.
