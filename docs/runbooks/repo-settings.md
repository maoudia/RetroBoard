# Repository settings (maoudia/RetroBoard)

Settings that cannot live in files. Apply once, then keep this list in sync.

## Branch protection on `main` (ruleset "main")

Applied by the maintainer tooling (`gh api repos/maoudia/RetroBoard/rulesets`); keep this list in sync with it.

- Pull request required with **one approving review**, code-owner review (`.github/CODEOWNERS`), stale approvals dismissed on a new push, approval of the last push not required (the bot approves after the last push), **no bypass actors, administrators included**.
  The approval comes from the `Agent review gate` workflow (`.github/workflows/agent-review-gate.yml`, `scripts/ci/review-gate.mjs`): `github-actions[bot]` approves when the spec gate, CodeQL, dependency review and OSV are green and the code scanner has no open alert or comment on the pull request, and requests changes with the list otherwise. It is a machine check, not a human review of the code: tests, the mutation run and the maintainer (code-owner paths: `.github/`, `apps/relay/`, licence files) cover the rest. The bot cannot approve a pull request it opened itself, so the release pull request needs the maintainer: approve it by hand, or set the secret `RELEASE_APPROVER_TOKEN` (a token of the maintainer account that can approve pull requests) and `release.yml` approves it.
  Apply this rule only after the workflow is on `main` (the bot cannot approve before that) and "Allow GitHub Actions to create and approve pull requests" is on, or every pull request waits for an approval nobody gives.
  Rebase merge for agent pull requests (a squash merge is authored by the GitHub account of whoever merges and adds a `Co-authored-by` trailer, which the one-author rule refuses; squash stays allowed for the release and Dependabot bots), linear history, branches deleted after merge, auto-merge allowed.
- Required status checks: `Specs, lint, types, architecture, unit`, `Static build, bundle budget, Worker dry run`,
  `Workflow lint (actionlint, zizmor)`, `Conventional Commits`, `Playwright (chromium 1/2)`, `Playwright (chromium 2/2)`,
  `CodeQL`, `Mutants of the changed files`.
- Block force pushes and deletions. No account bypasses the rules: in an emergency the maintainer edits the ruleset, merges, and restores it (the change is in the audit log).

## Actions

- Settings > Actions > General: "Read repository contents" default token permissions; allow
  GitHub Actions to create and approve pull requests (needed by release-please and by the review gate).
- Secrets: `CLAUDE_CODE_OAUTH_TOKEN` (run `claude setup-token`), `ANTHROPIC_API_KEY` (OpenCode), optional `RELEASE_APPROVER_TOKEN` (approves the release pull request, see above).
- Variables: `PROD_URL` (smoke tests, e.g. `https://retroboard.maoudia.com`), `OPENCODE_MODEL`
  (OpenCode model id, `provider/model`).
- Install the Claude GitHub App (`/install-github-app` in Claude Code) and, for OpenCode,
  `opencode github install`.

## Security

- Enabled: secret scanning, push protection, Dependabot alerts and security updates, private vulnerability
  reporting (Settings > Code security). Dependabot patch and minor updates merge by themselves when green
  (`.github/workflows/dependabot-automerge.yml`).

## Project board

- Create a GitHub Project (table or board), add a "Status" field, and enable the "Auto-add to
  project" workflow for `repo:maoudia/RetroBoard is:issue`. Existing issues are added once from
  the project with "Add items".
