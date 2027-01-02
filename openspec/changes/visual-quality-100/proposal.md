# Proposal

## Why

The brand and the controls now share the material of maoudia.com (`maoudia-brand-family`, `component-material`), but an audit of 33 screens on five screen sizes, in light and dark, still finds defects: the library of boards cannot be scrolled, two icons are never drawn, folded sections look like empty headings, small buttons are 29 px high, previews of decks overflow their cards, no glass bar is blurred in Chrome and Firefox, and the pages where a person starts take the theme of the season instead of the brand. Lighthouse gives 98 to 100 for accessibility where the owner asks for 100.

## What Changes

- **Entry pages are brand pages**: `/new`, `/new?kind=poker`, `/poker` and the library `/boards` show Studio; choosing a mood previews it, and boards and rooms keep their own theme.
- **Accessibility 100 on every audited page**: the skip link has a target on each page, the headings of the creation pages go down one level at a time, link texts say where they lead. The Lighthouse budget becomes 1 everywhere.
- **CSS defects fixed at their source**, each with a check: scrolling of the library, icons named in scripts, markers of folded sections, height of small buttons, deck previews, fan of cards, export pane, buttons of the invitation on a phone, blur of the glass bars, resize line of the columns, first column against the edge of the screen.

Out of scope: the switch that lets search engines index the site (`apps/web/site.json`, runbook "Search indexing"). It is the only SEO audit that still fails; the owner decides when it changes.

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `brand`: the pages where a person starts are brand pages.
- `accessibility`: a Lighthouse accessibility score of 100 is required on every audited page.
- `ui-coherence`: icons, folded sections, small buttons and scrolling pages.
