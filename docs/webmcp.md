# WebMCP

RetroBoard exposes tools to AI agents running in the user's browser through WebMCP
(change `webmcp-browser-agents`). The API is a draft of the W3C Web Machine Learning
Community Group; Chrome ships it through an origin trial.

## Origin trial

| Origin | Expires |
|---|---|
| `https://retroboard.maoudia.com` | 2027-03-30 |
| `https://retroboard-dev.maoudia.com` | 2027-03-30 |
| `https://retroboard.www-maoudia-com.workers.dev` | 2027-03-30 |

- Tokens live in `wrangler.jsonc` (`vars.ORIGIN_TRIAL_TOKENS`, keyed by host). They are public
  values, not secrets: browsers read them from response headers.
- The Worker adds `Origin-Trial: <token>` to HTML responses of the matching host only
  (`apps/relay/src/core/headers.ts`). No meta tag, so the CSP stays static.
- Trial window: Chrome 149 to 162, no later than 2027-03-30. Renew or remove the tokens before
  they expire. A unit test checks that each token's origin matches its host.
- Chrome disables a trial feature used on more than 1% of Chrome page loads. WebMCP is opt-in
  in RetroBoard, so this is not expected to matter.

## Manual check in Chrome

1. Open the site on one of the registered origins in Chrome 149 or later.
2. DevTools > Application > Frames > top > Origin Trials: `WebMCP` shows the token as valid.
3. Console: `document.modelContext ?? navigator.modelContext` is not `undefined`.

Local `wrangler dev` (localhost) gets no token; enable the experimental web platform features
flag in `chrome://flags` there.

## Agents are labelled (change `agents-first-class`)

A participant whose browser is worked through WebMCP is shown as an agent:

- The first tool call of a session signs a `participant.kind` event (`agent`); the signed log is the record,
  so every peer agrees. Closing the session, or switching the setting off, signs `human` again.
- Notes and actions created while the session is declared carry `agent: true` (set by the fold, from the
  author's declaration at that moment): ideas written before or after stay as they were.
- Participants, notes and actions show a robot badge (`agent.label`, fr and en); the board facilitator needs
  no extra step.
- Tool outputs say who wrote what: `authorKind` (`human` or `agent`) on ideas, cluster ideas and actions, and
  `agentParticipants` in `retro_get_board`.
- An older client keeps the event as an unknown body: it folds nothing from it and shows no badge.
- Limit: the label follows the session key, not the hand. A person who clicks in a tab while the agent session
  is declared is labelled as an agent too, until the session ends.

## The landing says so

The landing page has an "Agent friendly" section (`landing-agents`, strings `landing.agents.*`, fr and en): the robot badge, WebMCP today, the MCP server as coming (it is not shipped until `retro-mcp-and-agent-sessions` lands) and the export for agents. Update the section when the MCP server ships.
