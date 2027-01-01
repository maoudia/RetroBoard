# brand Specification Delta

## MODIFIED Requirements

### Requirement: One mark everywhere
The product SHALL show one mark, the "R of notes" logo (three notes that read as an R, two blue and one orange), in the app header, on the landing, as the favicon, as the installed-app icons and in the README, from SVG sources kept in the repository (lockup, mark alone, monochrome). The product name SHALL come from one i18n key and one SVG file, so that a rename changes those two files and the web manifest only.

#### Scenario: Dark interface
- **WHEN** the interface is in its dark variant or the browser tab strip is dark
- **THEN** the favicon and the header mark stay legible (the SVG favicon follows `prefers-color-scheme`)

#### Scenario: Installed on a phone
- **WHEN** a person installs the app on an Android or iOS home screen
- **THEN** the icon shows the mark without clipping (maskable icon with its safe zone) and the manifest names the product

## ADDED Requirements

### Requirement: Brand pages wear the brand
Every public page that is not a board, a room or a setup screen SHALL use the brand theme and the shared brand material in the light or dark variant of the visitor, whatever theme the season, the device or a board has set. Its first paint, before any script, SHALL already use the brand colours, and its text MUST keep the WCAG AA contrast in both variants.

#### Scenario: Seasonal theme
- **WHEN** a seasonal theme is active on the device and a visitor opens the security page
- **THEN** the page shows the brand typeface, colours and sky, not those of the seasonal theme

#### Scenario: Variant chosen in the app
- **WHEN** a visitor chose the dark variant on a device that prefers light
- **THEN** the page, its plates and its segmented controls are all drawn in the dark variant

#### Scenario: Reduced transparency
- **WHEN** the visitor prefers reduced transparency
- **THEN** the plates are opaque surfaces without blur

### Requirement: Brand kit page
The site SHALL publish a brand kit at `/brand` (French) and `/en/brand` (English), linked from the landing footer, that offers the marks for download as SVG and PNG, copies each brand colour, and shows the typefaces, the material and the voice; every file SHALL be served from the site origin.

#### Scenario: Taking the logo
- **WHEN** a visitor opens the brand kit and chooses a download
- **THEN** the file of the charter in `docs/brand/` is served by the site
