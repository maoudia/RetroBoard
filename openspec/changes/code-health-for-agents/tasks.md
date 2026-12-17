# Tasks

## 1. Formatting and lint budgets

- [x] 1.1 Prettier printWidth 120 on the repo, one commit in `.git-blame-ignore-revs`; verify `pnpm verify`
- [x] 1.2 ESLint max-lines 300, max-lines-per-function 60, complexity 12 as warnings; verify `pnpm verify`

## 2. Split the large files

- [ ] 2.1 transport/encrypted.ts split by concern; verify unit tests
- [ ] 2.2 board.vue and PrivateSection.vue panel logic moved to composables; verify unit tests and `pnpm e2e:core`

## 3. i18n per bounded context

- [ ] 3.1 fr and en dictionaries split by context; verify unit tests
- [ ] 3.2 Parity test per file and unused-key check; verify unit tests

## 4. Web and relay unit coverage

- [ ] 4.1 Web unit coverage threshold at the measured value; verify unit tests
- [ ] 4.2 Relay threshold raised from 30 % to 70 %; verify unit tests

## 5. Agent contract

- [ ] 5.1 AGENTS.md single entry point; verify docs check
- [ ] 5.2 Issue template agent-task and the `agent:ready` rule; verify docs check
