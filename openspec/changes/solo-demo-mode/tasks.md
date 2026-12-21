# Tasks

## 1. Example data

- [ ] 1.1 `buildDemoRetro` in `packages/application` and the `demo.*` keys in fr and en; verify unit tests (replayed into a ledger the board has the expected columns, groups, votes, actions and phase) and the pseudo-locale check

## 2. Toggle and board

- [ ] 2.1 The switch on the solo entry, the replay on the solo page, the "Demo" mark and "Start empty", fr and en; verify an e2e (on, off, start empty, no WebSocket), axe and `pnpm verify`

## 3. Guide

- [ ] 3.1 Mention the example in the getting-started chapter (fr and en), regenerate with `pnpm docs:tour && pnpm docs:guide`; verify `pnpm docs:check`
