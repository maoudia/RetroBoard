# Design

- Parsers return `{ rows, errors }` today; the change adds a `reason` code per rejected input (`not-text`, `no-columns`, `bad-row`, `too-large`, `over-limit`), mapped to i18n in the sheet. A malformed CSV row is reported, never "repaired" into a story.
- Vocabulary: a `room` variant key next to each shared string; the component picks by room kind. Board strings and board tests stay unchanged.
- Presence grouping is a pure function of the joins within the last 3 seconds; it already exists for boards (`presence.toast.joined.many`): use it for rooms and cap the visible names at 3.
- Table: the seat grid keeps its own scroll area inside the stage so the dock never covers a seat; checked per device class (phone, tablet, desktop, TV), not per width.
