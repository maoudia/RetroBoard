// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made model context doubles */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWebMcpAdapter, findModelContext } from '../app/adapters/webmcp'
import { createSessionAgreement, createSessionSigner } from '../app/adapters/signing'

afterEach(() => {
  vi.unstubAllGlobals()
  delete (document as any).modelContext
  delete (navigator as any).modelContext
})

const tool = (over: object = {}) =>
  ({
    name: 't',
    title: 'T',
    description: 'd',
    inputSchema: {},
    readOnly: true,
    run: async () => ({ ok: true }),
    ...over,
  }) as any

describe('webmcp edges', () => {
  it('has no context in prerendering, and falls back to navigator', () => {
    vi.stubGlobal('document', undefined)
    expect(findModelContext()).toBeNull()
    vi.unstubAllGlobals()
    const mc = { registerTool: vi.fn() }
    ;(navigator as any).modelContext = mc
    expect(findModelContext()).toBe(mc)
  })
  it('asks without a client, passes empty input, and disposes every handle shape', async () => {
    const unregisterTool = vi.fn()
    const unregister = vi.fn()
    const fn = vi.fn()
    const handles: unknown[] = [fn, { unregister }, undefined]
    let exec: any
    ;(document as any).modelContext = {
      registerTool: (d: any) => {
        exec ??= d.execute
        return handles.shift()
      },
      unregisterTool,
    }
    const onCall = vi.fn()
    const adapter = createWebMcpAdapter(async () => false, onCall)
    const confirm = vi.fn(() => ({ title: 'x' }))
    const dispose = adapter.register([tool({ confirm }), tool(), tool({ name: 'u' })])
    const out = await exec(undefined, undefined)
    expect(confirm).toHaveBeenCalledWith({})
    expect(JSON.parse(out.content[0].text).ok).toBe(false)
    expect(onCall).toHaveBeenCalled()
    dispose()
    expect(fn).toHaveBeenCalled()
    expect(unregister).toHaveBeenCalled()
    expect(unregisterTool).toHaveBeenCalledWith('u')
    expect(() => dispose()).not.toThrow()
  })
  it('swallows a disposer that throws and registers nothing without a context', () => {
    expect(createWebMcpAdapter(async () => true).register([tool()])()).toBeUndefined()
    ;(document as any).modelContext = {
      registerTool: () => () => {
        throw new Error('gone')
      },
    }
    expect(() => createWebMcpAdapter(async () => true).register([tool()])()).not.toThrow()
  })
})

describe('session seed store', () => {
  it('works without a usable sessionStorage', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    const a = await createSessionAgreement()
    expect(a).toBeDefined()
  })
  it('keeps the seed in sessionStorage', async () => {
    sessionStorage.clear()
    const a = await createSessionSigner()
    const b = await createSessionSigner()
    expect(sessionStorage.length).toBe(1)
    expect(a.publicKey).toBe(b.publicKey)
    await createSessionSigner({ get: () => 'short', set: () => undefined })
  })
})
