# Design

## Decisions

- **Parser**: hand-written, small, pure (`parseIcs(text) -> MeetingInfo | error`), RFC 5545 line unfolding and escaping, only the properties listed in the proposal. No dependency: available libraries are large (ical.js is MPL-2.0 and about 50 kB) for what we need; to be re-evaluated if recurrence rules beyond FREQ/INTERVAL are required.
- **Time zones**: DTSTART with TZID is interpreted with `Intl.DateTimeFormat` for the named zone (no tz database bundled); floating times are local.
- **Pasted text**: heuristics for the formats of Google Calendar and Outlook invitations in fr and en (title line, "date, start - end", time zone); every extracted field is shown for confirmation before use.
- **Agenda scaling**: the existing presets are scaled to the meeting length with `scalePhases(phases, totalMs)` keeping minimum phase lengths (PHASE_FLOOR_MS).
- **Privacy**: the file never leaves the browser; attendee emails are counted, never stored or displayed.

Where things live: parser and scaling in `packages/application` (pure); UI in `apps/web`.

Security and privacy note: nothing reaches the relay; the parser treats the file as untrusted text (size cap 256 kB, no HTML rendering of descriptions).

## Implementation notes

- **Where the import lives**: one "From a calendar invitation" disclosure under the title on the creation page, in both modes (it joins the title group of the simple budget, `C21` of the settings catalogue, so simple mode still shows four groups). It applies the title, sizes the agenda editor's phases and arms the reminder, so a second copy inside the advanced agenda editor would only duplicate it.
- **Meeting length**: only 15 to 180 minutes size the agenda (`meetingMinutes`); a stand-up slot or an all-day block leaves it unchanged and says so.
- **Sprint number**: a weekly recurrence moves the team's last title on by the periods that went by between that retro and the start of the invitation, at least one (`meetingTitle`); an invitation whose own title carries a number keeps it.
- **Reminder**: armed on the creation page for a start within 24 hours, shown while the page stays open. The start time is not kept on the board (no relay traffic, nothing to store).
