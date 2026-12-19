# Tasks

## 1. Domain

- [x] 1.1 Agent invitation token, scopes, quotas, expiry and revocation in the fold; verify unit tests (expired, over quota, revoked, out of scope)

## 2. Web

- [x] 2.1 Agent invitation dialog for facilitators (scopes, quota, expiry, copy link, warnings, fr/en); verify e2e
- [x] 2.2 Agents lane and robot badges, collapse, vote rules; verify e2e with a scripted agent client

## 3. MCP server

- [x] 3.1 Scaffold `apps/mcp` with MCP SDK stdio, join via invitation link, resync; verify an integration test joining a `wrangler dev` board
- [x] 3.2 Implement tools and resources with input schemas and untrusted-content wrapping; verify integration tests per tool
- [x] 3.3 README with Claude Code and OpenCode configuration snippets; verify `npx @retroboard/mcp --help` from a packed tarball (checked 2026-12-18: `pnpm pack`, install of the tarball, `retroboard-mcp --help` prints the usage; `publishConfig.provenance` is set in `apps/mcp/package.json`)
- [ ] 3.4 DEFERRED (needs a .github/workflows edit, left to a maintainer) - Publish workflow with provenance (`npm publish --provenance`, `id-token: write`); needs a `.github/workflows` edit, left to a maintainer request
