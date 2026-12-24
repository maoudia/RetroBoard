# Proposal

## Why

The owner asked to rethink the main page ("beautiful and state of art") before the release. The current landing is a template: the product sits below the fold, the first screen carries six competing controls, the three facts a visitor must grasp (retro boards and scrum poker, encrypted so the server sees nothing, no account) are a grey paragraph, and the page ignores the design system (forced light colour scheme, about 120 hard-coded hex colours, its own radii) so in dark mode the page stays white while its controls turn dark.

## What Changes

- **A new first screen**: the headline, one sentence, three facts (no account, end-to-end encrypted, nothing stored on a server), the Retro / Estimation choice with one filled call to action, and the real product beside or under it. The call to action is inside the first screen on every device class.
- **"What the server sees"**: the hero board has one control that flips its notes into the ciphertext the relay carries, and back. It shows the privacy claim instead of stating it.
- **Real light and dark from shared tokens**: the landing uses the Studio theme tokens (pinned, so a seasonal or personal board theme does not restyle the brand page) in the visitor's variant. The marketing exemption of the token tests (hex colours, radii, icons on labelled buttons) is removed.
- **Motion only where it explains**: notes landing and cursors on the board, the cipher flip, the walkthrough; all off under reduced motion. The pointer tilt and the blur reveals are removed.
- The sections below the fold keep their anchors, routes and copy meaning and are restyled with the tokens.

Out of scope: new claims, numbers or logos; new dependencies or fonts; the creation screens (change `create-actions-visible`) and the shared guards (change `ui-component-adoption`).

Bounded contexts: presentation layer only. No free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing`: a first screen that shows the product and the privacy claim, one primary action in view on every device class, light and dark from the shared tokens, motion only where it explains.
