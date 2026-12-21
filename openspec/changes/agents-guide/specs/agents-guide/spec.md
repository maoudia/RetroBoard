## ADDED Requirements

### Requirement: One guide to working with agents
The repository SHALL hold one contributor guide to agents that explains how to run an agent locally, how to write an issue an agent can take, how a run moves through the factory, how to read its score and review, what agents must never do, and how to change the factory, and AGENTS.md SHALL link it.

#### Scenario: New contributor
- **WHEN** a contributor wants an agent to implement a task group
- **THEN** the guide tells them which issue fields and labels to set and what happens until the pull request

### Requirement: The guide cannot drift from the factory
The part of the guide that lists stages, workers, skills and scorers SHALL be generated from `factory/` by `pnpm factory:sync`, and `pnpm factory:check` SHALL fail when it differs.

#### Scenario: Stage renamed
- **WHEN** a stage is renamed in `factory/factory.yaml` without running the sync
- **THEN** `pnpm factory:check` fails and names the guide

### Requirement: Board users learn to use agents
The user guide SHALL have a chapter in French and English on using agents with boards: connecting an MCP client, browser agents through WebMCP, the local AI companion and how agent participants are shown.

#### Scenario: Read in English
- **WHEN** a person opens the guide in English
- **THEN** the agents chapter is listed and its screenshots show the agent badge
