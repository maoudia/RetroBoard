## ADDED Requirements

### Requirement: The guide explains post-quantum protection
The user guide, in French and English, SHALL explain in plain words what a post-quantum board is, how to tell one (the shield), why links are longer, what happens to older boards and how to upgrade one, and what is not yet post-quantum; the "what's new" chapter SHALL announce it; the README SHALL state it with the same limits. The guide manifest, the chapters, the screenshots and the tour SHALL be regenerated in the same pull request as the behaviour.

#### Scenario: Chapter present
- **WHEN** the guide is generated after group 1
- **THEN** a chapter section and a what's-new entry exist in both languages and the guide check passes

#### Scenario: README
- **WHEN** a reader opens the README
- **THEN** the encryption row and the badge mention post-quantum key establishment and say that signatures are classical until the signature group ships
