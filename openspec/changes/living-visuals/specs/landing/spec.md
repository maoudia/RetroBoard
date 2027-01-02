# landing Specification Delta

## ADDED Requirements

### Requirement: The bar answers and says where the reader is
Each link of the bar of the home page SHALL change on hover and on press, and the part of the page on screen SHALL be marked, also for assistive technology. The bar SHALL offer light or dark in one press.

#### Scenario: Going to the themes
- **WHEN** a visitor presses "Themes"
- **THEN** the link gives under the press, the page goes there and "Themes" is marked as the current part

#### Scenario: Light or dark
- **WHEN** a visitor presses the moon
- **THEN** the page turns dark, and it is still dark after a reload

### Requirement: A footer with icons
The footer SHALL offer the source, the maker's profile, the guide, the news, the brand kit, the security page and the bug report as icons of at least 44 px, each with a name.

#### Scenario: Assistive technology
- **WHEN** a screen reader reads the icons
- **THEN** each link says its name

#### Scenario: Phone
- **WHEN** the footer is shown at 360 px
- **THEN** nothing scrolls sideways
