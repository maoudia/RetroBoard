---
status: accepted
date: 2026-11-29
decision-makers: Moncef Aoudia
---

# Local attention and notifications without push

## Context and Problem Statement

ADR-0023 chose in-app popups and local system notifications while the page is open, and shipped one switch ("time is up"). People also miss voting opening, their turn to talk, an assigned action or a reply in the chat while they are in another tab. How does RetroBoard get their attention without a server, a push service or board content in a third party's hands? OpenSpec change `attention-and-notifications`.

## Decision Drivers

* No server-side storage and zero infrastructure (ADR-0018); the relay must observe nothing new
* Board content is end-to-end encrypted: the text of a notification must not leak it by default
* The person stays in control: opt-in permission, importance in words, do not disturb, per-board mute
* Degrade silently on every browser (Safari, Firefox, iOS) and never rely on one surface or on colour alone

## Considered Options

* Keep ADR-0023 as it is: one system-notification switch for the end of the time
* Web Push through the browser push services, to reach closed browsers
* Local attention only, widened to categories, tab surfaces, grouping, privacy levels and an away digest

## Decision Outcome

Chosen option: "Local attention only, widened to categories, tab surfaces, grouping, privacy levels and an away digest", because every browser already folds the same signed log and knows what changed, so the device can decide alone whether something needs the person. Web Push would need a stored subscription, a server that signs and sends and the vendors' push services in between, which ADR-0018 rules out and which would put event metadata in third-party systems.

* A pure policy (`attentionFor`, `packages/application/src/attention`) decides from the folded state: the focus rule (nothing while the tab is visible), do not disturb, grouping (one notification per category with a count), the rate limit (one per 5 s and 6 per minute per board) and the privacy level of the text.
* Surfaces degrade in order: system notification, app badge, favicon dot, title prefix, then the digest on return. Each is one adapter that feature-detects its API.
* Eleven categories, seven important and on by default, four quiet and off. The text is generic by default (`private`); `names` and `full` are per-device opt-ins that say the text will appear in the operating system's notification centre.
* The permission is asked from a user gesture only: the switch in the centre, or a one-time in-page offer shown on return from the first hidden-tab event. A refusal is remembered and the other surfaces keep working.
* Nothing is sent: no relay message exists for attention. Preferences and per-board overrides are local settings.
* The former switch is replaced by the notification centre; whoever had it on keeps the timer and phase categories on.

### Consequences

* Good, because nothing leaves the device and the relay sees nothing new
* Good, because the default text carries no idea, name or chat text
* Good, because the tab surfaces and the digest work without any permission
* Bad, because a closed browser, a suspended mobile tab or a Safari tab in a normal iPhone tab gets nothing until the page wakes (the digest on return is the safety net)
* Bad, because browsers throttle hidden tabs, so a notification can arrive late

## More Information

Refines ADR-0023 (it stays valid: local only, opt-in); it does not replace it. Browser support and what degrades: `docs/notifications.md`. Accessibility: `docs/accessibility.md`. OpenSpec change: attention-and-notifications.
