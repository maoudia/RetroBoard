A board can estimate its tickets without becoming a poker room: the tickets are notes, each gets its own round of sealed cards, and the estimate that is kept stays on the note. It is the same board, the same link and the same people, encrypted like the rest; nothing is sent to Jira.

The short path: **Options, Import tickets**, paste your list; **Options, Estimate**, start; everyone plays a card, the facilitator reveals and keeps one; **Export the estimates** at the end.

## import
Paste one ticket per line, or a CSV exported from Jira. A key such as `PROJ-123` at the start of a line is recognised, so pasting the same list twice updates the notes and never doubles them. The tickets land in a "Tickets" column. An estimate that came with the CSV is kept and shows on the note as "was 5" in a dashed badge, until a round decides.

## start
**Options, Estimate** asks which columns the tickets come from (the Tickets column is chosen for you) and which deck to use, then starts. If the board has no agenda, a one-phase agenda is made; otherwise an estimation phase is added after the current one. Only the facilitators start it.

## phase
The ticket is on the table, the queue beside it (on a phone, behind **Up next**) and your cards at the foot. Everyone plays a card, nobody sees the others until the facilitator reveals. Then the facilitator keeps a card, votes again, parks the ticket or marks it to split; a majority of "split it" or "need more information" says which one to press. The estimate is a badge on the note for everyone, and editing the note keeps it.

## summary
The summary counts the tickets estimated, parked and to split, adds up the numeric estimates and counts the rounds. **Export the estimates** opens the export on the estimates only: a CSV that goes back into Jira's import (you name the field), a table to paste, a Markdown table, and the Estimation section of the report. Nobody's card appears next to a name in any export.
