# Tasks

## 1. Less time and fewer runners per change

- [x] 1.1 Three workers per shard, tests of one file in parallel, the specs that share a fake account in order; verify the core gate with three workers without a retry
- [x] 1.2 One job for the relay checks, one run of the unit tests on main; verify `actionlint` and `zizmor`
- [x] 1.4 A new push cancels the security scan of the previous one on a pull request; verify `actionlint` and `zizmor`
- [ ] 1.3 Measure the gate on the pull request and record it in `docs/quality.md`
