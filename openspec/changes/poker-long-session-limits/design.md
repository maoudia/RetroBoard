# Design

The fold stays as it is: it is the shared truth of every replica and its bounds protect the relay budgets (ADR-0042). Only the presentation changes.

- A pure helper `roundBudget(state)` returns `{ used, max, left }` from `state.rounds.length` and `MAX_ROUNDS`; the UI reads it. No second constant.
- "Continue in a new room" reuses the room-from-stories path of `poker-in-retroboard` (stories carried, no estimates, no ballots). The new room has a new key; the old room stays readable and exportable. The link between the two is shown once in the old room ("continued in a new room") by the moderator's device only; nothing is sent to the relay for it.
- Decision taken (ordinary product detail): the limits are not raised. 200 rounds are about 130 stories with a re-vote on a third of them, the size of a long refinement; raising the bound would raise the size of the log every late joiner replays. Revisit with measured replay time if the gate (`estimation-production-gate`) shows headroom.

Rejected: raising `MAX_ROUNDS` to 400 (replay cost, no measurement); auto-splitting a room silently (a new key without consent).
