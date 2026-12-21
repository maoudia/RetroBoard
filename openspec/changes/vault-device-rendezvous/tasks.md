# Tasks

## 1. A vault meeting room

- [ ] 1.1 Spike and ADR with `pnpm adr:new`: the room protocol carries a rendezvous room unchanged or needs a frame type, budgets checked against `packages/protocol/src/budgets.ts`; verify `pnpm adr:check`, `packages/protocol` tests and the relay contract tests
- [ ] 1.2 Daily room id derivation in `packages/crypto` and the join or leave rules (visible and unlocked, midnight overlap, cap of 8); verify unit tests with fixed vectors, the day change and the visibility rules on a fake clock

## 2. Exchange the missing segments

- [ ] 2.1 Rendezvous use case over the pairing data path: digest, manifest compare, ordered transfer, WebRTC with relay fallback, lazy board streams kept; verify application tests with two fake devices and a recording relay that finds no key or canary text
- [ ] 2.2 End to end: two browser contexts of one vault, an edit on one appears on the other with both open and no folder; a context that closes and comes back catches up; verify e2e

## 3. Show it and let it be turned off

- [ ] 3.1 Status words on the shield and in settings, the sheet line, the per-device switch, i18n fr and en; verify e2e (status, switch off stops joining), axe
- [ ] 3.2 Guide chapter `sync.md` (fr, en) with the manifest, privacy page (what the relay observes), `docs/architecture.md`; verify `pnpm docs:tour && pnpm docs:guide` and `pnpm docs:check`
