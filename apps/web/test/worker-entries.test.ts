import { afterEach, describe, expect, it, vi } from 'vitest'

/** The worker scripts and Nuxt plugins are thin glue: each is imported against a stand-in `self` / auto-import and driven by hand. */
interface Scope {
  postMessage: ReturnType<typeof vi.fn>
  onmessage: ((event: Record<string, unknown>) => unknown) | null
}
const scopeOf = (): Scope => ({ postMessage: vi.fn(), onmessage: null })
const tick = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  vi.doUnmock('~/adapters/sync/onedrive-worker-core')
  vi.doUnmock('@retroboard/crypto')
  vi.doUnmock('~/i18n')
  vi.doUnmock('~/utils/screen')
})

describe('provider worker scripts', () => {
  it.each(['dropbox', 'gdrive', 'github', 'net'])(
    '%s serves remote requests and ignores a foreign origin',
    async (name) => {
      const scope = scopeOf()
      vi.stubGlobal('self', scope)
      await import(`../app/adapters/sync/workers/${name}.ts`)
      expect(scope.onmessage).toBeTypeOf('function')
      scope.onmessage!({ origin: 'https://evil.example', data: { id: 1, op: 'forget' } })
      await tick()
      expect(scope.postMessage).not.toHaveBeenCalled()
      scope.onmessage!({ origin: '', data: { id: 2, op: 'forget' } })
      await tick()
      expect(scope.postMessage).toHaveBeenCalled()
    },
  )
})

describe('gravatar worker', () => {
  const load = async () => {
    const scope = scopeOf()
    vi.stubGlobal('self', scope)
    await import('../app/adapters/sync/workers/gravatar.ts')
    return scope
  }
  const send = async (scope: Scope, origin = '') => {
    scope.onmessage!({ origin, data: { url: 'https://gravatar.test/a' } })
    await tick()
  }

  it('answers the image it fetched, without credentials or a referrer', async () => {
    const blob = new Blob(['x'], { type: 'image/png' })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => blob })
    vi.stubGlobal('fetch', fetchMock)
    const scope = await load()
    await send(scope)
    expect(fetchMock).toHaveBeenCalledWith('https://gravatar.test/a', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    expect(scope.postMessage).toHaveBeenCalledWith({ blob })
  })

  it.each([
    ['a non-image body', { ok: true, blob: async () => new Blob(['x'], { type: 'text/html' }) }],
    ['a failed status', { ok: false, blob: async () => null }],
  ])('answers null for %s', async (_n, response) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    const scope = await load()
    await send(scope)
    expect(scope.postMessage).toHaveBeenCalledWith({ blob: null })
  })

  it('answers null when the network fails, and ignores a foreign origin', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)
    const scope = await load()
    await send(scope, 'https://evil.example')
    expect(fetchMock).not.toHaveBeenCalled()
    await send(scope)
    expect(scope.postMessage).toHaveBeenCalledWith({ blob: null })
  })
})

describe('onedrive worker script', () => {
  const load = async (handle: (r: unknown) => Promise<unknown>) => {
    let deps: { fetch: typeof fetch; emit: (r: unknown) => void } | undefined
    vi.doMock('~/adapters/sync/onedrive-worker-core', () => ({
      createWorkerCore: (d: typeof deps) => {
        deps = d
        return handle
      },
    }))
    const scope = scopeOf()
    vi.stubGlobal('self', scope)
    await import('../app/adapters/sync/workers/onedrive.ts')
    return { scope, deps: deps! }
  }

  it('forwards the core network and events, and transfers the bytes of a found object', async () => {
    const fetchMock = vi.fn().mockResolvedValue('response')
    vi.stubGlobal('fetch', fetchMock)
    const bytes = new Uint8Array([1, 2])
    const replies = [
      { id: 1, ok: true, value: { found: { bytes } } },
      { id: 2, ok: true, value: { found: null } },
      { id: 3, ok: false },
    ]
    let i = 0
    const { scope, deps } = await load(async () => replies[i++])
    expect(await deps.fetch('https://graph.test', {})).toBe('response')
    deps.emit({ event: 'refresh-token' })
    expect(scope.postMessage).toHaveBeenCalledWith({ event: 'refresh-token' })

    scope.onmessage!({ origin: 'https://evil.example', data: { id: 0 } })
    await tick()
    expect(i).toBe(0)

    for (const reply of replies) {
      scope.onmessage!({ origin: '', data: { id: reply.id } })
      await tick()
      expect(scope.postMessage).toHaveBeenLastCalledWith(reply, reply.id === 1 ? [bytes.buffer] : [])
    }
  })
})

describe('verify worker script', () => {
  it('answers the verdict of the hybrid check with the id of the request', async () => {
    const verifyHybridHere = vi.fn().mockResolvedValue(true)
    vi.doMock('@retroboard/crypto', () => ({ verifyHybridHere }))
    const scope = { postMessage: vi.fn(), onmessage: null as ((e: unknown) => Promise<void>) | null }
    vi.stubGlobal('self', scope)
    await import('../app/adapters/verify-worker.ts')
    const sig = new Uint8Array([1])
    await scope.onmessage!({ data: { id: 7, author: 'a', signature: sig, proof: sig, message: sig } })
    expect(verifyHybridHere).toHaveBeenCalledWith('a', sig, sig, sig)
    expect(scope.postMessage).toHaveBeenCalledWith({ id: 7, ok: true, from: 'rb-verify-worker' })
  })
})

describe('client plugins', () => {
  const plugin = async (path: string) => {
    vi.stubGlobal('defineNuxtPlugin', (fn: unknown) => fn)
    return ((await import(path)) as { default: (app?: unknown) => void }).default
  }

  it('locale-preview reads ?lang=pseudo from the address', async () => {
    const wantsPseudo = vi.fn().mockReturnValue(true)
    const pseudoLocale = { value: false }
    vi.doMock('~/i18n', () => ({ pseudoLocale, wantsPseudo }))
    vi.stubGlobal('window', { location: { search: '?lang=pseudo' } })
    ;(await plugin('../app/plugins/locale-preview.client.ts'))()
    expect(wantsPseudo).toHaveBeenCalledWith('?lang=pseudo')
    expect(pseudoLocale.value).toBe(true)
  })

  it('vault starts the vault store', async () => {
    const init = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('useVaultStore', () => ({ init }))
    ;(await plugin('../app/plugins/vault.client.ts'))()
    expect(init).toHaveBeenCalledOnce()
  })

  it('screen applies the width now and on each resize', async () => {
    const applyScreen = vi.fn()
    vi.doMock('~/utils/screen', () => ({ applyScreen }))
    const listeners: Record<string, () => void> = {}
    const win = { innerWidth: 800, addEventListener: (t: string, f: () => void) => (listeners[t] = f) }
    vi.stubGlobal('window', win)
    ;(await plugin('../app/plugins/screen.client.ts'))()
    expect(applyScreen).toHaveBeenLastCalledWith(800)
    win.innerWidth = 1200
    listeners.resize!()
    expect(applyScreen).toHaveBeenLastCalledWith(1200)
  })

  it('prerender-payload drops the pinia state once the page is rendered', async () => {
    const hooks: Record<string, () => void> = {}
    const nuxtApp = { hook: (n: string, f: () => void) => (hooks[n] = f), payload: { pinia: { a: 1 }, other: 1 } }
    ;(await plugin('../app/plugins/prerender-payload.server.ts'))(nuxtApp)
    hooks['app:rendered']!()
    expect(nuxtApp.payload).toEqual({ other: 1 })
  })
})
