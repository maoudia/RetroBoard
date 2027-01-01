# Proposal

## Why

The owner finds the design and the branding of RetroBoard weak and asks for the level of maoudia.com, with a visible synergy between the two. Today the mark is a three-bar chart that says nothing of the product and is unrelated to the parent brand, the teal and grey palette is generic, the landing is a stack of flat cards, and the other public pages (security, legal, formats, Scrum Poker, errors) wear whatever seasonal board theme is on, so the brand has no constant face.

## What Changes

- **A new mark**: three notes on a board that read as the R of RetroBoard, in the blue and the orange of the family. Icons, favicon, share images, banner and lockups are rendered from it.
- **One palette and one typeface**: the Studio theme takes the blue, the orange, the Ink and Mona Sans (OFL 1.1, self-hosted) of the family.
- **A shared material** (`packages/ui/src/material.css`): sky of three lights, glass plates, floating bar, one night plate, large tight headlines.
- **The landing rebuilt on it**, with drawn feature cards and a link to the maker in the footer.
- **Every public page of the brand pins the brand theme** in the visitor's variant; the theme of a board or of the season no longer restyles it. The user guide follows.
- The chosen segment of a segmented control is a raised neutral chip: blue is left to the one action of the view.
- **A brand kit page** at `/brand`, like maoudia.com/brand: marks to download, colours to copy, letters, material, voice.

Out of scope: a banner editor like the maoudia.com studio, the boards and the other themes, the copy and its claims, the routes, a picker of materials as on maoudia.com.

Bounded contexts: presentation layer only. No free-plan impact (static assets only).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `brand`: the mark is the R of notes, and the pages of the brand always wear the brand.
- `landing`: the landing names its maker.
