## ADDED Requirements

### Requirement: Frame size is measured in bytes
The relay SHALL close a connection with code 1009 when a message is larger than the frame limit in UTF-8 bytes, not in characters.

#### Scenario: Multi-byte text
- **WHEN** a message has fewer characters than the limit but more bytes
- **THEN** the relay closes with 1009
