---
status: accepted
date: 2026-12-10
decision-makers: Moncef Aoudia
---

# Gravatar is opt-in and fetched by a worker with its own policy

## Context and Problem Statement

The profile offers a Gravatar picture (change `profile-avatars-and-team-space`, task 1.4). The product promises no third-party origin in the page, and the site is static: the page policy cannot differ per person. How can Gravatar be contacted only by someone who asked for it?

## Decision Drivers

* No third-party origin in the page policy (the one exception stays `hooks.slack.com`, ADR-0033).
* No request to Gravatar unless the person turned it on.
* An email, or anything derived from it, must not reach other participants.

## Considered Options

* Add `gravatar.com` to the page `img-src` for everyone
* A worker script with its own policy
* Drop Gravatar

## Decision Outcome

Chosen option: "A worker script with its own policy", as for the sync providers (ADR-0039). `/sync/gravatar.js` is served with `connect-src https://gravatar.com https://*.gravatar.com` and `default-src 'none'`. The page loads it only while Gravatar is on, receives the picture as a blob and shows it as a `data:` URL, which the page policy already allows.

Only the SHA-256 of the email is kept, in this browser: it is not synced, not exported in a settings file and not sent in presence. The picture is therefore visible to its owner only; the others see the persona or initials. Sharing it would hand every participant a hash that can be checked against a list of addresses.

### Consequences

* Good, because the page policy is unchanged and nothing is contacted when Gravatar is off.
* Bad, because other participants do not see the picture.
* Bad, because the lookup relies on Gravatar answering with CORS headers, which an owner check confirms live (`docs/owner-checks.md`).

## More Information

ADR-0033, ADR-0039. Revisit if participants ask to see each other's pictures.
