/** `retroboard-mcp`: joins the board of RETROBOARD_INVITE and serves MCP on stdio. Logs go to stderr, never board content. */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import pkg from '../package.json'
import { BoardClient, readAgentLink } from './board-client'
import { createServer } from './server'

const HELP = `retroboard-mcp ${pkg.version}
Lets an AI agent take part in a RetroBoard retro, over MCP (stdio).

  RETROBOARD_INVITE="<agent link>" npx @retroboard/mcp

Environment:
  RETROBOARD_INVITE     the agent link the facilitator copied (or pass it as the first argument)
  RETROBOARD_PASSCODE   the passcode, for a protected board

The key stays on this machine: the relay only receives encrypted envelopes.`

async function main(): Promise<void> {
  const [first] = process.argv.slice(2)
  if (first === '--help' || first === '-h') {
    console.log(HELP)
    return
  }
  if (first === '--version') {
    console.log(pkg.version)
    return
  }
  const link = first ?? process.env.RETROBOARD_INVITE
  if (!link) throw new Error('No invitation link. Set RETROBOARD_INVITE or run with --help.')
  const board = new BoardClient(readAgentLink(link), {
    ...(process.env.RETROBOARD_PASSCODE ? { passcode: process.env.RETROBOARD_PASSCODE } : {}),
  })
  await board.connect()
  const server = createServer(board, pkg.version)
  const transport = new StdioServerTransport()
  transport.onclose = () => board.close()
  process.stdin.on('end', () => {
    board.close()
    process.exit(0)
  })
  await server.connect(transport)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
