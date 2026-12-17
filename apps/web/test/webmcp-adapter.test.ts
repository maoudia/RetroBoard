import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentTool } from '@retroboard/application'
import { createWebMcpAdapter } from '../app/adapters/webmcp'

type Registered = {
  name: string
  execute: (input?: Record<string, unknown>) => Promise<{ content: { text: string }[] }>
}

function installContext() {
  const tools = new Map<string, Registered>()
  vi.stubGlobal('document', {
    modelContext: {
      registerTool: (t: Registered) => {
        tools.set(t.name, t)
      },
      unregisterTool: (n: string) => {
        tools.delete(n)
      },
    },
  })
  return tools
}
afterEach(() => vi.unstubAllGlobals())

const tool = (run: AgentTool['run'], confirm?: AgentTool['confirm']): AgentTool => ({
  name: 't',
  title: 'T',
  description: 'd',
  inputSchema: { type: 'object', properties: {} },
  readOnly: true,
  run,
  ...(confirm ? { confirm } : {}),
})

describe('WebMCP adapter: the agent session hook', () => {
  it('tells the page an agent called a tool before the tool runs, on every call', async () => {
    const tools = installContext()
    const order: string[] = []
    createWebMcpAdapter(
      async () => true,
      () => order.push('call'),
    ).register([
      tool(() => {
        order.push('run')
        return { ok: true, data: 1 }
      }),
    ])
    await tools.get('t')!.execute({})
    await tools.get('t')!.execute()
    expect(order).toEqual(['call', 'run', 'call', 'run'])
  })

  it('counts a declined confirmation as an agent call too, and runs without a hook', async () => {
    const tools = installContext()
    const onCall = vi.fn()
    createWebMcpAdapter(async () => false, onCall).register([
      tool(
        () => ({ ok: true, data: 1 }),
        () => ({ title: 'x', items: [] }),
      ),
    ])
    const out = await tools.get('t')!.execute({})
    expect(JSON.parse(out.content[0]!.text)).toMatchObject({ ok: false })
    expect(onCall).toHaveBeenCalledTimes(1)
    createWebMcpAdapter(async () => true).register([tool(() => ({ ok: true, data: 2 }))])
    expect(JSON.parse((await tools.get('t')!.execute({})).content[0]!.text)).toEqual({ ok: true, data: 2 })
  })
})
