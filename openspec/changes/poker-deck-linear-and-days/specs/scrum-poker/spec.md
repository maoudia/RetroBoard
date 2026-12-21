## MODIFIED Requirements

### Requirement: Seven deck families
The room SHALL offer eight decks, each with its own look and its default special cards: Fibonacci with the Spiral look, modified Fibonacci with Cairn, T-shirt sizes with Tee, powers of two with Doubles, linear (1 to 10) with Peaks, complexity (1 to 5) with Peaks, time (1h, 2h, 4h, 1d, 2d, 3d, 4d, 5d, 1w, 2w) with Hourglass, and confidence (1 to 5) with Focus. Every picture SHALL be generated from tokens and inline vector paths, with no image file, no remote asset and no hard-coded colour.

#### Scenario: The presets
- **WHEN** the gallery is opened
- **THEN** it offers the eight decks in that order, Fibonacci chosen, each with its look, and the first card of the Fibonacci deck is 0 and the last is 89

#### Scenario: Linear
- **WHEN** the moderator chooses the linear deck
- **THEN** the hand shows 1, 2, 3, 4, 5, 6, 7, 8, 9 and 10 followed by the special cards

#### Scenario: Four and five days
- **WHEN** the moderator chooses the time deck
- **THEN** the hand shows 4d and 5d between 3d and 1w

#### Scenario: Doubling is the picture
- **WHEN** the Doubles card 16 and the card 8 are compared
- **THEN** the 16 fills twice as many cells of the grid as the 8

#### Scenario: A deck wears any look
- **WHEN** a custom deck is given the Hourglass look
- **THEN** each scale card shows its share of sand by rank, whatever its label

#### Scenario: No image
- **WHEN** the poker pages are built
- **THEN** no card picture is an image file, a remote asset or a data URI, and the glyphs are paths drawn with theme tokens
