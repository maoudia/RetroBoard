# Proposal

## Why

The security audit of 2026-12-23 listed three low findings with plain fixes: an unstretched key derivation accepted for a password wrap (L2), a frame size measured in characters (L4) and a Jira site set in the room that turns story keys into links without showing where they lead (L6).

## What Changes

- **L2.** A password wrap never uses the unstretched `hkdf-sha256`; only the recovery wrap, derived from a high-entropy key, may. Wrapping refuses it and unwrapping returns no key. No stored vault uses it for a password (the app writes Argon2id or PBKDF2 there).
- **L4.** The relay measures a frame in bytes, not characters.
- **L6.** The story link of the poker table shows the host it leads to. Setting the site stays a moderator command (confirmed in `POKER_PRIVILEGED`).

Out of scope: L1 (sealing the Slack webhook) and L3 (shared limiter bucket without a client address): each needs a product choice.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `storage-vault`, `relay-core`, `jira-import`.
