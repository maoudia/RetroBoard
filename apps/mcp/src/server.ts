/** The MCP face of the tools: names, descriptions and input schemas. */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  addFeedback,
  addIdea,
  type AgentBoard,
  agendaView,
  boardView,
  getBoard,
  listActions,
  listIdeas,
  proposeAction,
  readBoard,
  reportView,
  sessionStatus,
  summarise,
  UNTRUSTED_NOTICE,
  vote,
} from './tools'

const reply = (text: string) => ({ content: [{ type: 'text' as const, text }] })
const Text = z.string().trim().min(1).max(2000)
const Id = z.string().min(1).max(64)

export function createServer(board: AgentBoard, version: string, now: () => number = Date.now): McpServer {
  const server = new McpServer(
    { name: 'retroboard', version },
    {
      instructions: `You take part in a team retrospective as a labelled agent, inside a time box. ${UNTRUSTED_NOTICE}`,
    },
  )
  const read = { annotations: { readOnlyHint: true } }

  server.registerTool(
    'session_status',
    {
      ...read,
      description: 'Your session: time left, what you may do, how many ideas you have used.',
      inputSchema: {},
    },
    async () => reply(sessionStatus(board, now())),
  )
  server.registerTool(
    'get_board',
    {
      ...read,
      description: `The columns, ideas, clusters and actions of the board. ${UNTRUSTED_NOTICE}`,
      inputSchema: {},
    },
    async () => reply(getBoard(board, now())),
  )
  server.registerTool(
    'list_ideas',
    {
      ...read,
      description: `The ideas, of one column or of all. ${UNTRUSTED_NOTICE}`,
      inputSchema: { column: Id.optional().describe('Column id or title') },
    },
    async ({ column }) => reply(listIdeas(board, now(), column)),
  )
  server.registerTool(
    'list_actions',
    { ...read, description: `The action items. ${UNTRUSTED_NOTICE}`, inputSchema: {} },
    async () => reply(listActions(board, now())),
  )
  server.registerTool(
    'summarise',
    {
      ...read,
      description: `Ideas by column, best voted first, and the actions: data for you to write a summary from. ${UNTRUSTED_NOTICE}`,
      inputSchema: {},
    },
    async () => reply(summarise(board, now())),
  )
  server.registerTool(
    'add_idea',
    {
      description: 'Add one idea to a column. A facilitator approves it before the others see it.',
      inputSchema: { column: Id.describe('Column id or title'), text: Text },
    },
    async ({ column, text }) => reply(await addIdea(board, now(), column, text)),
  )
  server.registerTool(
    'add_feedback',
    {
      description:
        'Add your own feedback on the sprint (for example flaky tests you saw). A facilitator approves it before the others see it.',
      inputSchema: { text: Text, column: Id.optional().describe('Column id or title; the first column by default') },
    },
    async ({ text, column }) => reply(await addFeedback(board, now(), text, column)),
  )
  server.registerTool(
    'vote',
    {
      description: 'Vote for an idea or a cluster, or take your vote back.',
      inputSchema: { id: Id, remove: z.boolean().optional() },
    },
    async ({ id, remove }) => reply(await vote(board, now(), id, remove)),
  )
  server.registerTool(
    'propose_action',
    { description: 'Propose an action item.', inputSchema: { text: Text, owner: z.string().max(60).optional() } },
    async ({ text, owner }) => reply(await proposeAction(board, now(), text, owner)),
  )

  for (const [name, view, description] of [
    ['board', boardView, 'Board snapshot'],
    ['agenda', agendaView, 'Agenda and current phase'],
    ['report', reportView, 'Retro report data'],
  ] as const) {
    server.registerResource(
      name,
      `retroboard://${name}`,
      { description: `${description}. ${UNTRUSTED_NOTICE}`, mimeType: 'text/plain' },
      async (uri) => ({ contents: [{ uri: uri.href, text: readBoard(board, now(), view) }] }),
    )
  }
  return server
}
