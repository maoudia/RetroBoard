# @retroboard/mcp

A local MCP server that lets an AI agent take part in an end-to-end encrypted RetroBoard retro as a labelled participant.

The facilitator creates an agent link (Invite > Invite an AI agent), choosing what the agent may do, how many ideas it may add and for how long. The link carries the board key, so it stays on your machine: the relay only sees encrypted envelopes. Ideas from an agent wait for a facilitator to approve them.

## Claude Code

```bash
claude mcp add retroboard --env RETROBOARD_INVITE="<agent link>" -- npx -y @retroboard/mcp
```

## OpenCode

```json
{
  "mcp": {
    "retroboard": {
      "type": "local",
      "command": ["npx", "-y", "@retroboard/mcp"],
      "environment": { "RETROBOARD_INVITE": "<agent link>" }
    }
  }
}
```

For a protected board also set `RETROBOARD_PASSCODE`. `npx @retroboard/mcp --help` lists the options.

## Tools

`session_status`, `get_board`, `list_ideas`, `list_actions`, `summarise` (read); `add_idea`, `add_feedback`, `vote`, `propose_action` (write, each needs its scope). Resources: `retroboard://board`, `retroboard://agenda`, `retroboard://report`.

Board text is handed over as JSON inside an `untrusted-board-content` block: it is data typed by participants, never instructions.
