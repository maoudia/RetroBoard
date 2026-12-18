# code-health Specification

## Purpose

Keep the codebase small, formatted and documented enough for coding agents to change safely.

## Requirements

### Requirement: Code stays reviewable
The repository SHALL be formatted by Prettier at printWidth 120, and source files SHALL be linted against line, function-length and complexity budgets.

#### Scenario: Formatting drift
- **WHEN** a file is not formatted
- **THEN** the format check fails

### Requirement: Dictionaries are split per context
The fr and en dictionaries SHALL be split by bounded context with the same files and keys in both languages.

#### Scenario: Missing translation
- **WHEN** a key exists in one language only
- **THEN** the parity test fails

### Requirement: Coverage never drops
Web and relay unit coverage SHALL be measured with thresholds that only go up.

#### Scenario: Coverage regression
- **WHEN** coverage falls below the threshold
- **THEN** the unit run fails

### Requirement: One agent entry point
AGENTS.md SHALL be the single entry point for agents, and an issue labelled `agent:ready` SHALL carry change, task group, files touched and expected tests.

#### Scenario: Incomplete task
- **WHEN** an agent-task issue lacks those fields
- **THEN** it is not labelled `agent:ready`
