# Design

- **Guard** (`tests/e2e/mobile-visual.spec.ts`): for each page and width, evaluate in the page: `document.documentElement.scrollWidth <= innerWidth`; every visible element's bounding box inside the viewport unless an ancestor scrolls; for elements with a `box-shadow` or focus outline, the nearest `overflow: hidden|clip` ancestor must contain the shadow's extent. Runs in the core suite once green.
- **Fixes** live where the faulty rule is (components or `packages/ui` stylesheet); no new local tokens.
- **Screenshots**: each fix pull request attaches before and after at the three widths.

## Open input

The owner's screenshots. Task group 2 waits for them; group 1 can land first and will find part of the defects by itself.

## Security and privacy

No change.
