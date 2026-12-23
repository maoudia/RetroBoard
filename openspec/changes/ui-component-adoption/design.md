# Design

- **Guards** extend `apps/web/test/design-tokens.test.ts`. Per-file counts live in `apps/web/test/ui-baselines.json`; a test fails when a file's count is above its baseline or a file is missing from it with a non-zero count. Lower a number when you remove a use, never raise it.
- **Tokens**: `--z-sticky`, `--z-popover`, `--z-popup`, `--z-toast`, `--z-skip` in `base.css` (plus `--z-raised` for in-component stacking), `--tap` (44 px) and `--tap-min` (24 px) in `base.css`, `--ibtn` and `--ibtn-sm` in `packages/ui/src/tokens.css`.
- **Breakpoints**: a media width maps to the nearest documented one, then is checked at the widths around the move (600 to 720 px in the toolbar). Container-specific widths that are not a screen class (a card, a dialog) use a container query or `min()` instead of a media query.
- **IconButton** keeps today's look: md is `--ctl-h` (36 px), sm is 30 px. On a coarse pointer its `::after` grows the hit area to `--tap`, so the global coarse-pointer list in `base.css` no longer needs it. `.mini-btn` and `.ico-btn` are deleted. `.icon-btn` (the labelled toolbar button) and `.hit` (an overlay that covers a stepper segment, not an icon button) stay until the toolbar moves to `Button` (task group 4.2); the AppToolbar `fit()` and the label-hiding rules still key on `.icon-btn`.

## Security and privacy

No change.
