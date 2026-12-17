/** A real MCP client drives `apps/mcp` over stdio against the board of a real browser (changes retro-mcp-and-agent-sessions and agent-feedback-and-timeboxed-sessions). */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, type Page, test } from '@playwright/test'
import { axe, collectProblems, createBoard, join, noteByText } from './helpers'

const cli = fileURLToPath(new URL('../../apps/mcp/dist/cli.js', import.meta.url))

test.beforeAll(() => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../../apps/mcp/scripts/build.mjs', import.meta.url))])
})

async function invite(page: Page, opts: { max?: number; vote?: boolean } = {}) {
  await createBoard(page, { template: 'start-stop-continue', keepShare: true })
  await page.getByTestId('share-agents').click()
  await page.getByTestId('agent-name').fill('CI bot')
  if (opts.max !== undefined) await page.getByTestId('agent-max').fill(String(opts.max))
  if (opts.vote) await page.getByTestId('agent-scope-vote').click()
  await page.getByTestId('agent-create').click()
  const link = await page.getByTestId('agent-link').inputValue()
  return link
}

const clients: Client[] = []
// A failed assertion must not leave an MCP server running.
test.afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()))
})

async function mcp(link: string) {
  const client = new Client({ name: 'e2e', version: '1.0.0' })
  clients.push(client)
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [cli],
      env: { RETROBOARD_INVITE: link },
      stderr: 'inherit',
    }),
  )
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const out = await client.callTool({ name, arguments: args })
    return { text: (out.content as { text: string }[]).map((c) => c.text).join('\n'), error: out.isError === true }
  }
  return { client, call }
}

test('an agent adds feedback that the facilitator approves, within its quota, until it is stopped', async ({
  page,
  browser,
}) => {
  const problems = await collectProblems(page)
  const link = await invite(page, { max: 2 })
  await expect(page.getByTestId('agent-session')).toContainText('0/2')
  expect(
    (await axe(page).include('[data-testid="agent-form"]').include('[data-testid="agent-sessions"]').analyze())
      .violations,
  ).toEqual([])
  await page.keyboard.press('Escape')
  // Bob joins with the participants' link: the creator's address bar holds the facilitator link.
  await page.getByTestId('btn-share').click()
  const invitation = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const { page: bob } = await join(browser, invitation, 'Bob')

  const agent = await mcp(link)
  expect((await agent.call('session_status')).text).toContain('"state":"running"')
  expect((await agent.call('add_feedback', { text: '3 flaky tests this sprint' })).error).toBe(false)

  // Pending: the facilitator sees it, Bob does not.
  await expect(noteByText(page, '3 flaky tests this sprint')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('[data-testid^="pending-"]')).toHaveCount(1)
  await expect(noteByText(bob, '3 flaky tests this sprint')).toHaveCount(0)
  await page.locator('[data-testid^="approve-"]').click()
  await expect(noteByText(bob, '3 flaky tests this sprint')).toBeVisible()

  // Labelled, in its own foldable lane, and without votes.
  await expect(bob.locator('[data-testid^="agents-lane-"] [data-testid^="agent-"]').first()).toBeVisible()
  await expect(noteByText(bob, '3 flaky tests this sprint').locator('[data-testid^="vote-"]')).toHaveCount(0)
  await bob.locator('[data-testid^="agents-toggle-"]').click()
  await expect(noteByText(bob, '3 flaky tests this sprint')).toHaveCount(0)

  const board = (await agent.call('get_board')).text
  expect(board).toContain('<untrusted-board-content>')
  expect(board).toContain('3 flaky tests this sprint')
  expect((await agent.client.readResource({ uri: 'retroboard://report' })).contents[0]).toMatchObject({
    uri: 'retroboard://report',
  })

  // Rejected ideas leave the board; the quota stays used.
  expect((await agent.call('add_idea', { column: 'Stop', text: 'second' })).error).toBe(false)
  await expect(noteByText(page, 'second')).toBeVisible()
  await page.locator('[data-testid^="reject-"]').click()
  await expect(noteByText(page, 'second')).toHaveCount(0)
  const over = await agent.call('add_idea', { column: 'Stop', text: 'third' })
  expect(over).toMatchObject({ error: true })
  expect(over.text).toContain('agent-quota')
  expect((await agent.call('vote', { id: 'x' })).text).toContain('scope "vote"')

  await page.getByTestId('btn-share').click()
  await page.getByTestId('share-agents').click()
  await page.getByTestId('agent-stop').click()
  await expect(page.getByTestId('agent-session')).not.toContainText('+10')
  await expect
    .poll(async () => (await agent.call('session_status')).text, { timeout: 10_000 })
    .toContain('"state":"stopped"')
  expect((await agent.call('add_feedback', { text: 'late' })).text).toContain('stopped')
  expect((await agent.call('get_board')).error).toBe(true)
  expect(problems).toEqual([])
})

test('a vote and an action from an agent, once the facilitator allows votes on agent ideas', async ({ page }) => {
  const link = await invite(page, { vote: true })
  await page.getByTestId('agent-scope-action').click()
  await page.getByTestId('agent-name').fill('Coder')
  await page.getByTestId('agent-create').click()
  const full = await page.getByTestId('agent-link').inputValue()
  expect(full).not.toBe(link)
  await page.keyboard.press('Escape')

  const agent = await mcp(full)
  await agent.call('add_idea', { column: 'Start', text: 'review the pipeline' })
  await page.locator('[data-testid^="approve-"]').click()
  expect((await agent.call('propose_action', { text: 'Fix the flaky tests', owner: 'team' })).error).toBe(false)
  const id = /"id":"([^"]+)","text":"review the pipeline"/.exec((await agent.call('list_ideas')).text)![1]!
  expect((await agent.call('vote', { id })).text).toContain('not-votable')

  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-agent-votes').click()
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await agent.call('vote', { id })).error, { timeout: 10_000 }).toBe(false)
  expect((await agent.call('list_actions')).text).toContain('Fix the flaky tests')
  expect((await agent.call('summarise')).text).toContain('review the pipeline')
})
