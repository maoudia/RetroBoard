## ADDED Requirements

### Requirement: Zoom level changes ease
A change of the note zoom level SHALL ease to the new size in under 300 ms, animating only transform, and SHALL change at once when the person prefers reduced motion.

#### Scenario: Zoom in
- **WHEN** a participant steps the note zoom from 100% to 120%
- **THEN** the notes grow smoothly to the new size in under 300 ms and no task blocks the main thread for more than 50 ms on a 60-note board

#### Scenario: Reduced motion
- **WHEN** reduced motion is on and the participant changes the zoom level
- **THEN** the notes take the new size at once
