import {
  agreementKeyPair,
  fromBase64Url,
  fromUtf8,
  type HybridKeyPair,
  hybridKeyPair,
  openFrom,
  openHybrid,
  parseBundle,
  randomBytes,
  randomKey,
  sealHybrid,
  sealTo,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'
import {
  commitBundle,
  commitKey,
  committedNumber,
  committedNumberPq,
  type JoinMsg,
  JOIN_TTL_MS,
  newJoinCode,
  normalizeJoinCode,
} from './join-code'

/**
 * The two sides of the join code (change short-links-and-join), free of Nuxt so they are unit tested:
 * the person holding the board shows a code and lets knockers in, the joiner knocks with a one-time key.
 * The channel to the side room on the relay is injected.
 */
export interface JoinChannel {
  send(msg: JoinMsg): void
  close(): void
}
export interface ChannelHandlers {
  onMessage(m: JoinMsg): void
  onOpen?(): void
  onClose?(): void
}
export type OpenChannel = (code: string, handlers: ChannelHandlers) => Promise<JoinChannel>

/** A request whose key was committed before the holder's challenge (change join-code-drop-fallback: nothing else is listed). */
/** `pq`: the key is a hybrid bundle (a post-quantum board), the link is sealed to it with the hybrid KEM. */
export interface Knock {
  n: string
  name: string
  pub: string
  number: string
  pq?: true
}
/** `imitation`: two requests showed the same safety number, so both were refused (someone tried to pass for another person). */
export interface HostState {
  code: string | null
  expiresAt: number
  knocks: Knock[]
  connected: boolean
  imitation: boolean
}

/** Role of the board-link hand-off in the hybrid seal (binds the blob to this use). */
export const HANDOFF_PURPOSE = 'rb/join/handoff'
export const MAX_KNOCKS = 5
export const JOINER_WAIT_MS = 90_000
/** A joiner tells the person to update the app when the holder does not answer its committed knock within this time (an older holder). */
export const COMMIT_WAIT_MS = 3_000
export type JoinState = 'idle' | 'connecting' | 'waiting' | 'outdated' | 'denied' | 'timeout' | 'failed'

export interface HostDeps {
  openChannel: OpenChannel
  newCode?: () => string
  now?: () => number
  ttlMs?: number
}

/** Holder side: any participant who has the board can show a code (valid 10 minutes) and let a knocker in. */
export function createJoinHost(deps: HostDeps, state: HostState) {
  const { openChannel, newCode = newJoinCode, now = Date.now, ttlMs = JOIN_TTL_MS } = deps
  let channel: JoinChannel | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  // Knocks whose safety number is still being computed: they count against the limit and the duplicates already.
  const pending = new Set<string>()
  // Safety numbers seen twice for this code: nobody gets in with them, whatever the name or the nonce.
  const imitated = new Set<string>()
  // Committed knocks waiting for their key: nonce -> commitment, name and the challenge sent back.
  const commits = new Map<string, { c: string; cq?: string; name: string; h: Uint8Array }>()
  // The board of the current code is post-quantum: only a knock that commits to a hybrid bundle is answered (the floor of a `q` board).
  let pqBoard = false

  /** A key pair is cheap to search for until its number matches another person's: two identical numbers are an imitation. */
  function addKnock(k: Knock) {
    const twin = state.knocks.find((x) => x.number === k.number)
    if (twin || imitated.has(k.number)) {
      imitated.add(k.number)
      state.knocks = state.knocks.filter((x) => x.number !== k.number)
      state.imitation = true
      return
    }
    state.knocks = [...state.knocks, k]
  }
  // The link is read when somebody is let in, so it is always the current one.
  let linkOf: () => string = () => ''

  function stop() {
    clearTimeout(timer)
    channel?.close()
    channel = null
    pending.clear()
    commits.clear()
    imitated.clear()
    state.code = null
    state.knocks = []
    state.connected = false
    state.imitation = false
  }

  async function start(link: () => string) {
    stop()
    const c = newCode()
    pqBoard = /#q=/.test(link())
    state.code = c
    state.expiresAt = now() + ttlMs
    timer = setTimeout(stop, ttlMs)
    const ch = await openChannel(c, {
      onOpen: () => {
        state.connected = true
      },
      onClose: () => {
        state.connected = false
      },
      onMessage: (m) => {
        if (m.t === 'knock2') {
          if (
            state.knocks.length + pending.size + commits.size >= MAX_KNOCKS ||
            pending.has(m.n) ||
            commits.has(m.n) ||
            state.knocks.some((k) => k.n === m.n)
          )
            return
          // The holder's value is chosen after the commitment, so a key cannot be searched for a number.
          // A post-quantum board never answers a knock that carries no commitment to a hybrid bundle: the person is told to update the app.
          if (pqBoard && !m.cq) return
          const h = randomBytes(16)
          commits.set(m.n, { c: m.c, ...(m.cq ? { cq: m.cq } : {}), name: m.name, h })
          channel?.send({ t: 'challenge', n: m.n, h: toBase64Url(h), ...(pqBoard ? { pq: true as const } : {}) })
          return
        }
        if (m.t === 'reveal') {
          const held = commits.get(m.n)
          if (!held) return
          if (pqBoard) {
            // The safety number commits to the whole bundle (SHA-384), so a relay that swaps the ML-KEM half changes it or fails the commitment.
            const bundle = m.bundle ? fromBase64Url(m.bundle) : null
            if (!bundle || !held.cq || !parseBundle(bundle)) return
            commits.delete(m.n)
            pending.add(m.n)
            void (async () => {
              const [ok, number] = await Promise.all([
                commitBundle(bundle, m.n).then((x) => x === held.cq),
                committedNumberPq(bundle, held.h, m.n),
              ])
              if (!pending.delete(m.n) || state.code !== c || !ok) return
              addKnock({ n: m.n, name: held.name, pub: m.bundle!, number, pq: true })
            })()
            return
          }
          const pub = fromBase64Url(m.pub)
          if (!pub || pub.length !== 32) return
          commits.delete(m.n)
          pending.add(m.n)
          void (async () => {
            const [ok, number] = await Promise.all([
              commitKey(pub, m.n).then((x) => x === held.c),
              committedNumber(pub, held.h, m.n),
            ])
            if (!pending.delete(m.n) || state.code !== c || !ok) return
            addKnock({ n: m.n, name: held.name, pub: m.pub, number })
          })()
          return
        }
      },
    })
    if (state.code !== c) {
      ch.close()
      return
    }
    channel = ch
    linkOf = link
  }

  /** Seals the board link to the knocker's one-time key: nobody else, the relay included, can open it. */
  async function admit(k: Knock) {
    const pub = fromBase64Url(k.pub)
    if (!pub || !channel) return
    // A hybrid knock is sealed to its bundle with no fallback: a failure leaves the person waiting, never sends the link under X25519 alone.
    const ct = k.pq
      ? await sealHybrid(pub, utf8(linkOf()), utf8(k.n), HANDOFF_PURPOSE)
      : await sealTo(pub, utf8(linkOf()), utf8(k.n))
    channel.send({ t: 'let', n: k.n, ct: toBase64Url(ct) })
    state.knocks = state.knocks.filter((x) => x.n !== k.n)
  }

  function refuse(k: Knock) {
    channel?.send({ t: 'deny', n: k.n })
    state.knocks = state.knocks.filter((x) => x.n !== k.n)
  }

  return { start, stop, admit, refuse }
}

export interface JoinerState {
  state: JoinState
  number: string
}
export interface JoinerDeps {
  openChannel: OpenChannel
  origin: string
  waitMs?: number
}

/** Joiner side: knocks with a one-time commitment and waits for the link, sealed to that key, or for a refusal. */
export function createJoiner(deps: JoinerDeps, ui: JoinerState) {
  const { openChannel, origin, waitMs = JOINER_WAIT_MS } = deps
  let cancel: (() => void) | null = null

  function reset() {
    cancel?.()
    cancel = null
    ui.state = 'idle'
    ui.number = ''
  }

  /** Resolves to the room path and hash (`/boards#...`, or `/board#...` from a holder on an older version, or `/poker/room#...` for a poker room), or null. */
  async function join(text: string, displayName: string): Promise<string | null> {
    const code = normalizeJoinCode(text)
    if (!code) {
      ui.state = 'failed'
      return null
    }
    reset()
    ui.state = 'connecting'
    const me = await agreementKeyPair()
    // A hybrid key for post-quantum boards. If the post-quantum code cannot load, the knock is the classical one and a post-quantum holder ignores it.
    const hy: HybridKeyPair | null = await hybridKeyPair(randomKey()).catch(() => null)
    const n = toBase64Url(crypto.getRandomValues(new Uint8Array(12)))
    return await new Promise<string | null>((resolve) => {
      let done = false
      let ch: JoinChannel | null = null
      let unanswered: ReturnType<typeof setTimeout> | undefined
      let pqMode = false
      const finish = (link: string | null, next: JoinState) => {
        if (done) return
        done = true
        clearTimeout(timer)
        clearTimeout(unanswered)
        ch?.close()
        ui.state = next
        resolve(link)
      }
      const pub = toBase64Url(me.publicKey)
      const name = displayName.slice(0, 40)
      /** An older holder ignores the committed knock: say so, and keep listening in case the answer is only slow. */
      const noAnswer = () => {
        if (!done && !ui.number) ui.state = 'outdated'
      }
      const timer = setTimeout(() => finish(null, 'timeout'), waitMs)
      cancel = () => finish(null, 'idle')
      void openChannel(code, {
        onOpen: () => {
          ui.state = 'waiting'
          void Promise.all([
            commitKey(me.publicKey, n),
            hy ? commitBundle(hy.bundle, n) : Promise.resolve(undefined),
          ]).then(([c, cq]) => {
            if (done) return
            ch?.send({ t: 'knock2', n, c, name, ...(cq ? { cq } : {}) })
            unanswered = setTimeout(noAnswer, COMMIT_WAIT_MS)
          })
        },
        onClose: () => finish(null, 'failed'),
        onMessage: (m) => {
          if (m.n !== n) return
          if (m.t === 'deny') return finish(null, 'denied')
          if (m.t === 'challenge') {
            // The holder answered: reveal the key, and show the number that depends on the holder's value.
            const h = fromBase64Url(m.h)
            if (!h || h.length !== 16 || ui.number) return
            clearTimeout(unanswered)
            ui.state = 'waiting'
            // The holder says its board is post-quantum: the number and the hand-off use the hybrid bundle.
            pqMode = m.pq === true && hy !== null
            ch?.send({ t: 'reveal', n, pub, ...(hy ? { bundle: toBase64Url(hy.bundle) } : {}) })
            void (pqMode ? committedNumberPq(hy!.bundle, h, n) : committedNumber(me.publicKey, h, n)).then((number) => {
              if (!done) ui.number = number
            })
            return
          }
          if (m.t !== 'let') return
          const ct = fromBase64Url(m.ct)
          // A post-quantum holder's hand-off opens only with the hybrid key; a classical blob in that mode is refused, not tried.
          void (
            ct
              ? pqMode
                ? openHybrid(hy!, ct, utf8(n), HANDOFF_PURPOSE)
                : openFrom(me, ct, utf8(n))
              : Promise.resolve(null)
          ).then((pt) => {
            const link = pt ? fromUtf8(pt) : ''
            // Only a link to this site's board page or poker room page is followed.
            const own = link.startsWith(origin) ? link.slice(origin.length) : link
            if (/^\/(boards?|poker\/room)#/.test(own)) finish(own, 'idle')
            else finish(null, 'failed')
          })
        },
      })
        .then((c) => {
          ch = c
          if (done) c.close()
        })
        .catch(() => finish(null, 'failed'))
    })
  }

  return { join, cancel: reset }
}
