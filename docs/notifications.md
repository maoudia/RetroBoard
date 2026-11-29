# Attention and notifications

How RetroBoard gets the attention of a person who is in another tab, without a server and without a push service (ADR-0045, refining ADR-0023). The model is pure and lives in `packages/application/src/attention`; the web adapters are `apps/web/app/utils` (`favicon`, `tab-title`, `app-badge`, `system-notify`, `notify-text`) driven by `apps/web/app/composables/useAttention.ts`. Everything is decided on the device from the folded board state; no message is sent for attention.

## Rules

- Focus rule: nothing is raised while the tab is visible and focused.
- Do not disturb (30 minutes, 1 hour, 2 hours, until turned off) keeps items for the digest and shows nothing.
- One system notification per category at a time (a tag), with a count; at most one per 5 seconds and 6 per minute per board.
- Text: `private` (generic, the default), `names`, `full` (a per-device opt-in; the text appears in the operating system's notification centre).
- Per-board overrides (mute, or a category on or off for one board) are stored in `retroboard:attention-boards` on this device.
- The permission is requested from a user gesture only.

## Browser support and what degrades

| Capability | Chrome, Edge, Brave (desktop, Android) | Firefox (desktop, Android) | Safari macOS | Safari iOS and iPadOS |
|---|---|---|---|---|
| Dynamic favicon | yes | yes | partial: the tab icon updates when the tab is visible in the strip, often not in the background | no tab strip icon: skipped |
| Title prefix | yes | yes | yes | yes |
| `Notification` while the tab lives | yes | yes | yes (macOS 13 and later, when the page is allowed) | only for an installed web app (Add to Home Screen, iOS 16.4 and later), not in a normal tab |
| `setAppBadge` | installed app | no | installed app (macOS Sonoma and later) | installed app (iOS 16.4 and later) |
| Notification action buttons | not used | no | no | no |
| Background throttling | tabs are throttled after a few minutes: events are folded when the page wakes | similar | stricter on battery | strict: the page can be suspended and nothing is delivered meanwhile |

Degradation is silent and ordered: system notification, app badge, favicon, title, then the digest on return. The notification centre lists what works on the current browser.

## Tests

- Unit: `packages/application/test/attention.test.ts`, `apps/web/test/notify-text.test.ts`, `system-notify.test.ts`, `notify-offer.test.ts`, `attention-surfaces.test.ts`, `settings-migration.test.ts`.
- End to end: `tests/e2e/attention-*.spec.ts` (favicon, title and badge, system notifications with a mocked `Notification`, the centre, per-board overrides, the digest, 360 px in the pseudo-locale, reduced motion, nothing sent to the relay) and the axe runs of the centre and the digest in light and dark.
