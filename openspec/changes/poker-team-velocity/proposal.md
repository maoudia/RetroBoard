# Proposal

## Why

Owner feedback (2026-12-21): after a poker round the team wants to see what the points mean in working days, with the team's own velocity remembered ("1 point = 1 workday", "1.7 points = 1 workday"). Today a team keeps its decks in the team space (`team-space`: "A team keeps its poker decks") but no velocity, and the results show points only.

## What Changes

- **A team velocity.** A team in the local team space keeps a velocity in points per workday (a positive number with at most one decimal, 0.1 to 50) and an on/off switch. It is **on by default** with 1 point per workday for a new or older team.
- **Shown in the results.** When the switch is on and the deck is numeric (Fibonacci, modified Fibonacci, powers of two, complexity, linear, or a custom deck whose scale cards are all numbers), the results and the agreed estimate show the equivalent in workdays ("8 pts = about 4.7 days at 1.7 pts/day"). Non-numeric decks (T-shirt, time, confidence) never show it.
- **Set in the room or in the team.** The moderator changes the velocity and the switch from the room's options (a room setting written in the encrypted room, so everyone sees the same conversion) and from the team page; the room starts from its team's value.

Out of scope: computing velocity from past sprints, burndown, any server-side history, any Jira field write.

Bounded contexts: Estimation (room setting and a pure conversion), Team space (local value). One new room event sent only when the moderator changes the value: negligible relay traffic, no free-plan impact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scrum-poker`: results show workdays from the room's velocity.
- `team-space`: a team remembers its velocity.
