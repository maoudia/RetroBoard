# Brand charter

The visual identity of RetroBoard, written down once. Change: `brand-identity` (epic #450), mark and palette redrawn as one family with maoudia.com (change `maoudia-brand-family`). The interface colours below are the Studio theme (`packages/themes/src/studio.ts`) described in words, and `scripts/brand/test/charter.test.ts` fails when a value of that table differs from the theme or a text pair falls under 4.5:1. The brand palette (next section) is the identity itself: it is used by the mark, the icons and the share images, never by a theme.

Status: the mark and the signature were accepted as the owner's choice (2026-12-18, mark redrawn 2027-01-01); the owner can still replace them: the mark is one SVG input and `pnpm brand:render` regenerates everything. The name is a working name until the trademark check (`docs/owner-checks.md`, R1).

## Signature

| Language | Signature |
|---|---|
| fr | Des retros qui finissent en actions. |
| en | Retros that end in actions. |

Proposed in #451, to confirm or replace. The product name is written `RetroBoard` (one word, capital R and B), never "Retro Board" or "RETROBOARD".

## One family with maoudia.com

RetroBoard is a product of maoudia.com and looks like it. Both share the two colours and what they mean (orange is a person, blue is the machine or the shared thing), the typeface, and the materials: a sky of three soft lights, a floating capsule bar, one blue key per view and one dark plate for a moment of night. One material per product tells them apart at first sight: maoudia.com starts in glass, LinkStead in soft and RetroBoard in matte (paper and ink); a visitor can choose any of the three, and that choice always wins. What stays RetroBoard's own: its mark (three notes that make an R), the sticky notes, and the themes of the boards.

The glass base lives in `packages/ui/src/material.css`, soft and matte (the default) in `packages/ui/src/windows.css`. It applies to the pages of the brand only (landing, security, legal, formats, Scrum Poker page, release notes, connection check, error pages): `BrandSky.vue` in a page pins the Studio theme in the visitor's variant and lights the sky, so a seasonal or board theme never restyles the brand. A board keeps the material of its own theme.

## Brand palette

| Role | Name | Value |
|---|---|---|
| A person | Orange | #FF6900 |
| The shared board, the action | Blue | #2B7FFF |
| The name, one-colour marks, dark ground | Night blue | #16276B |
| Light ground | Sky | #E9F0F9 |

There is no black in the brand: the darkest colour is the night blue. In the mark the two colours are gradients lit from the top left: blue `#6DB3FF` to `#1D4ED8` and `#38C6F4` to `#2563EB`, orange `#FFC25C` to `#FF5F00`; the app icon is a blue tile, `#5AA2FF` to `#1E3FAE`. The flat values above are for everything else. The same two colours serve light and dark grounds. Both are graphic colours: never set text in them on a light ground (Orange is 2.8:1 and Blue 3.8:1 on white). Text and controls use the interface colours below, where the accent is a deeper blue.

## Colours (interface)

Values are the Studio theme tokens, light variant and dark variant (each participant picks one; the board theme stays the same). `Token` is the key of `ThemeTokens`; the CSS variable is the same name in kebab-case (`accentInk` is `--accent-ink`). The contrast column is the ratio of the text pair, light then dark; every pair is at least 4.5:1 (WCAG AA).

| Colour | Token | Light | Dark | Text pair | Contrast |
|---|---|---|---|---|---|
| Page | `bg` | `#e9f0f9` | `#0d1222` | `text` on `bg` | 16.48 / 17.23 |
| Surface | `surface` | `#fdfeff` | `#1a2036` | `text` on `surface` | 18.73 / 14.89 |
| Ink | `text` | `#0a1022` | `#f3f6fd` | `text` on `bg` | 16.48 / 17.23 |
| Secondary text | `muted` | `#4a566e` | `#aeb9d0` | `muted` on `surface` | 7.30 / 8.17 |
| Accent | `accent` | `#2450b8` | `#85b0ff` | `accent` on `surface` | 7.14 / 7.40 |
| Accent ink | `accentInk` | `#ffffff` | `#0a1022` | `accentInk` on `accent` | 7.21 / 8.69 |
| Danger | `danger` | `#b81c18` | `#ff8078` | `danger` on `surface` | 6.46 / 6.60 |
| Success | `success` | `#166b34` | `#4cd07a` | `success` on `surface` | 6.53 / 8.14 |
| Sticky note | `note-1` | `#fff4c2` | `#fff4c2` | `noteInk` on `note-1` | 17.09 / 17.09 |

`note-1` is the first of `noteColors`: sticky notes keep their colour in both variants, with `noteInk` (`#0a1022`) as text. Components never hard-code a hex; they use the tokens (`docs/design-system.md`).

## Type

| Role | Typeface | Use |
|---|---|---|
| Wordmark | Mona Sans 740 | `RetroBoard` in the lockup, converted to outlines in the SVG: no font dependency, never retyped. |
| Display | Mona Sans Variable, 680 to 760, tight | The headline of a page of the brand (`--fs-hero`, `--fs-display`): very large, letter spacing -0.03 to -0.045 em. |
| Body and interface | Mona Sans Variable | Everything the product says, in the Studio theme. |
| Code and keys | The monospace of the system | Keys, links, shortcuts, code. |

Mona Sans (OFL 1.1) is bundled with the site, weight axis only (40 kB): no remote font, no CDN (CSP, `AGENTS.md`). Sizes come from `--fs-*` (`docs/design-system.md`).

## Tone of voice

- Calm and direct: say what happened and what to do, without apologising or shouting.
- Plain words over jargon: "retro", "note", "vote", "action"; no "synergy", no "empower".
- Active verbs, short sentences, the person as the subject ("you").
- Privacy stated as a fact, not a slogan: "encrypted in your browser, the relay never sees the content".
- No exclamation marks, no emoji in the product; a light touch of humour is allowed on the landing only.
- Every user-facing string exists in French and English (i18n), written for each language, not translated word for word.

## The mark

"The R of notes": three notes on a board, set so that they read as the R of RetroBoard. The tall blue note is the column, the round orange one is the person, the blue foot is the action that follows. Drawn on a 48 grid with an even gap of 2.5 and corners of 4.5: column `x5 y4 14x40`, head `x21.5 y4 21.5x23` with a round right side, foot `x21.5 y29.5 21.5x14.5` with a swept top right. Solid shapes, no outline, so it holds at 16 px. The wordmark is `RetroBoard` in night blue (white on dark grounds). Sources in `docs/brand/`:

| File | Use |
|---|---|
| [`mark.svg`](brand/mark.svg) | The mark alone, in colour. |
| [`lockup.svg`](brand/lockup.svg) | The mark and the wordmark, in colour: README, press, share images. |
| [`mark-mono.svg`](brand/mark-mono.svg) | One colour (night blue), for stamps, fax, embossing, single-colour print. |
| [`lockup-mono.svg`](brand/lockup-mono.svg) | The lockup in one colour. |
| [`favicon.svg`](brand/favicon.svg) | The app icon: white notes on a blue gradient tile, the person in orange (corner radius 18 of 72). |

The app draws the mark inline (`apps/web/app/components/BrandMark.vue`, in the application bar, the landing nav and the setup page); the sources above are for everything else.

### Rules of use

- **Clear space**: keep at least a quarter of the mark's height free on every side (10 px on the 40 px of the R).
- **Minimum size**: the mark alone 16 px; the lockup 96 px wide. Below that, use the mark alone.
- **Monochrome**: on a photo, a busy ground or a one-colour medium, use the `-mono` files in night blue on light grounds and in white on dark grounds (change the fill only).
- **Grounds**: the mark sits on white, on a pale or a very dark ground. On any other ground use the app icon tile.
- **App icon**: white notes on the blue gradient tile, the person in orange; the same on light and dark tabs.
- **Do not**: stretch or rotate the mark, swap or change the two colours, move the three notes, close the gaps, add a shadow or another gradient, outline the wordmark, set the wordmark in another typeface.

The public brand kit (`/brand`, `/en/brand`, `BrandPage.vue`) offers these files; `pnpm brand:render` copies them to `apps/web/public/brand/`.

## Renaming

The product name lives in three places, so a rename is one pull request:

1. the i18n key `brand.name` (fr and en);
2. `docs/brand/lockup.svg` and `lockup-mono.svg` (the wordmark is outlines: regenerate the paths from Mona Sans 740);
3. `apps/web/public/manifest.webmanifest` (`name`, `short_name`).

The name "RetroBoard" is a working name until the trademark search (INPI, EUIPO) is done, which is the owner's task (`docs/roadmap.md`, R1).

## Site origin

`apps/web/site.json` holds the site origin (`origin`, default `https://retroboard.maoudia.com`) that absolute URLs are built from (share images, group 3 of the change). A self-hosted instance changes it there only.

## Files of the identity

Sources are SVG files in `docs/brand/`; `pnpm brand:render` (`scripts/brand/render.mjs`, Playwright) renders everything below and records the hash of each source in `docs/brand/renders.json`. `scripts/brand/test/renders.test.ts` (in `pnpm verify`) fails when a source changed and the renders did not.

| File | What |
|---|---|
| `docs/brand/favicon.svg` | Source of the favicon: the app icon (white notes on the blue gradient tile). Copied to `apps/web/public/favicon.svg`. |
| `apps/web/public/favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | The icon kit (the maskable icon keeps the mark inside the 80 percent safe zone). |
| `apps/web/public/manifest.webmanifest` | Name from `brand.name`, `theme_color` from the accent token (written by the render). |
| `docs/brand/og-template.svg` | Share template with `{title}`, `{signature}` and `{privacy}` placeholders, filled per language. |
| `apps/web/public/og/fr.png`, `og/en.png` | Share images, 1200 x 630, under 200 kB. |
| `docs/brand/social-banner.png` | GitHub social preview, 1280 x 640 (upload it in the repository settings; shown at the top of the README). |

## Press kit

Everything a journalist or a partner needs, all in `docs/brand/`:

| Asset | Files |
|---|---|
| Mark, PNG 512 x 512 | [`mark-light.png`](brand/mark-light.png), [`mark-dark.png`](brand/mark-dark.png), [`mark-mono.png`](brand/mark-mono.png) |
| Mark, SVG | [`mark.svg`](brand/mark.svg), [`mark-mono.svg`](brand/mark-mono.svg) |
| Lockup, PNG | [`lockup-light.png`](brand/lockup-light.png), [`lockup-dark.png`](brand/lockup-dark.png), [`lockup-mono.png`](brand/lockup-mono.png) |
| Lockup, SVG | [`lockup.svg`](brand/lockup.svg), [`lockup-mono.svg`](brand/lockup-mono.svg) |
| Banner | [`social-banner.png`](brand/social-banner.png) |
| Colours and signature | the tables above |
| Screenshots (the guide pictures of the real app, English, light and dark) | `screenshots/create-form`, `screenshots/invite-share`, `screenshots/actions-drawer`, each `-light.webp` and `-dark.webp` |

The `dark` files are for dark grounds (the wordmark in white). The screenshots are copied from `apps/web/public/guide/img/` by `pnpm brand:render`; retake them with `pnpm docs:tour`.
