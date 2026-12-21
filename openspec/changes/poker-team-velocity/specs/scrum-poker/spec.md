## ADDED Requirements

### Requirement: Points are shown in workdays from the team velocity
A poker room SHALL hold a velocity in points per workday (0.1 to 50, one decimal) and an on/off switch, on by default at 1 point per workday and started from its team's value. While it is on and the deck is numeric, the results and the agreed estimate SHALL show the equivalent in workdays rounded to one decimal; a non-numeric deck SHALL NOT show it. Only the moderator SHALL change the velocity, and every participant SHALL see the same conversion.

#### Scenario: Default
- **WHEN** a new room with the Fibonacci deck reveals an agreed 5
- **THEN** the result reads 5 points and about 5 workdays at 1 point per workday

#### Scenario: A team velocity
- **WHEN** the moderator sets 1.7 points per workday and the team agrees on 8
- **THEN** every participant sees about 4.7 workdays next to the 8

#### Scenario: Off
- **WHEN** the moderator switches the velocity off
- **THEN** no workday line is shown in the results or the estimate badge

#### Scenario: T-shirt sizes
- **WHEN** the deck is T-shirt sizes
- **THEN** no workday line is shown and the velocity field says it applies to numeric decks only

#### Scenario: Not the moderator
- **WHEN** a participant without moderation rights sends a velocity change
- **THEN** every replica ignores it
