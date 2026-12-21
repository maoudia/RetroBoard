## ADDED Requirements

### Requirement: The zoom moves smoothly
Opening the zoom SHALL grow the card from the note's place to its final place while the board dims, closing SHALL shrink it back to the note, and previous or next SHALL slide the card in the direction of travel. Each motion SHALL last under 400 ms, animate only transform and opacity, and SHALL NOT play when the person prefers reduced motion.

#### Scenario: Open
- **WHEN** a participant double taps a note
- **THEN** the card grows from the note to the centre in under 400 ms

#### Scenario: Next
- **WHEN** the participant taps next
- **THEN** the card slides towards the left and the next idea slides in from the right

#### Scenario: Reduced motion
- **WHEN** reduced motion is on and the participant opens, steps and closes the zoom
- **THEN** each change happens at once without animation
