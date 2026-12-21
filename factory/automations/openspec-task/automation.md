---
displayName: OpenSpec task group intake
triggers:
  - provider: github
    event: issue_labeled
    filter:
      repos:
        - maoudia/RetroBoard
      labels:
        in:
          - agent:claude
          - agent:opencode
---
Take the labelled issue through the factory blueprint. The issue must carry `agent:ready` and meet the definition of
ready in `AGENTS.md`; `agent:claude` runs Claude Code (`claude.yml`), `agent:opencode` runs OpenCode (`opencode.yml`).
Link the pull request back to the issue.
