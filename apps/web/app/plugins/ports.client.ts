import type {
  ChannelFactory,
  ChannelHandlers,
  ClipboardPort,
  FilePort,
  NotifierPort,
  ReplicaStorePort,
  SignerPort,
} from '@retroboard/application'
import { deriveRingContentKey } from '~/utils/content-key'
import type { KeyRing } from '@retroboard/domain'
import { createIdbReplicaStore, openReplicaDb } from '~/adapters/replica-idb'
import { withJournal } from '~/adapters/replica-journal'
import { createSessionReplicaStore, withSessionFallback } from '~/adapters/replica-session'
import {
  createIdbVault,
  createSessionVault,
  createVault,
  openVaultDb,
  type PasscodeVault,
} from '~/adapters/passcode-vault'
import { createVerifyWorker, installVerifyWorkers, verifyPoolSize } from '~/adapters/verify-client'
import { createSessionAgreement, createSessionSigner, ed25519Verifier, signerFor } from '~/adapters/signing'
import { LocalRelaySocket } from '~/transport/local-relay'
import { buildWs2Url, EncryptedRelayTransport } from '~/transport/encrypted'
import { forgetDrafts } from '~/adapters/sealed-storage'
import { download } from '~/utils/export'

export interface Ports {
  /**
   * Protocol v2: end-to-end encrypted room for a key ring. `creator`: this tab is the one that just created the board
   * (it alone may write its first event). `solo`: the relay lives in this tab, same engine, nothing leaves it.
   */
  encryptedChannelFactory(
    ring: KeyRing,
    passcode?: string,
    opts?: { creator?: boolean; solo?: boolean },
  ): ChannelFactory
  /** The same transport for a Scrum Poker room: signed with the voter's own key, which is also the moderator's key when the link carries the secret. */
  pokerChannel(
    ring: KeyRing,
    passcode: string | undefined,
    signer: SignerPort,
    handlers: ChannelHandlers,
  ): EncryptedRelayTransport
  clipboard: ClipboardPort
  file: FilePort
  notifier: NotifierPort
  /** Where this device keeps boards (IndexedDB, or the tab in private modes and with "until I leave"). */
  replica: ReplicaStorePort | null
  /** Passcodes remembered on this device (sealed), or in the tab only. */
  vault: PasscodeVault
}

/** Composition root: the only place where application ports meet browser adapters. */
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const { push } = useToasts()
  const settings = useSettingsStore()
  let durable: ReplicaStorePort | null
  try {
    durable = typeof indexedDB === 'undefined' ? null : createIdbReplicaStore(openReplicaDb())
  } catch {
    durable = null
  }
  // An action is shown before IndexedDB commits it: the journal keeps it (synchronously) in case the tab goes away first.
  if (durable) {
    try {
      durable = withJournal(durable, localStorage)
    } catch {
      /* no localStorage: the store alone */
    }
  }
  let session: ReplicaStorePort | null = null
  try {
    session = createSessionReplicaStore(sessionStorage)
  } catch {
    /* no storage at all: memory only */
  }
  // Private modes without IndexedDB keep the board in this tab (sessionStorage): a reload or back and forward reopens it.
  const replica: ReplicaStorePort | null = session ? withSessionFallback(durable, session) : durable
  // The durable copy is always kept (minimum one day): a board must reopen from this browser even when nobody else is online.
  const replicaFor = (): ReplicaStorePort | null => replica
  // Retention sweep, deferred: the board being opened marks its room as live first, so it is never swept while it opens.
  // The drafts and typed text of a purged board go with it (they are sealed, but have no use without the board).
  const sweep = () => {
    if (settings.s.retentionDays > 0)
      void replica
        ?.purge(Date.now() - settings.s.retentionDays * 86_400_000)
        .then(forgetDrafts)
        .catch(() => {})
  }
  let durableVault: PasscodeVault | null
  try {
    durableVault = typeof indexedDB === 'undefined' || !crypto?.subtle ? null : createIdbVault(openVaultDb())
  } catch {
    durableVault = null
  }
  let tabVault: PasscodeVault
  try {
    tabVault = createSessionVault(sessionStorage)
  } catch {
    tabVault = { get: async () => null, set: async () => {}, delete: async () => {}, purge: async () => 0 }
  }
  const vault = createVault(durableVault, tabVault, () => false)
  const sweepVault = () => {
    if (settings.s.retentionDays > 0) void vault.purge(Date.now() - settings.s.retentionDays * 86_400_000)
  }
  setTimeout(() => {
    sweep()
    sweepVault()
  }, 20_000)
  if (durable) void usePersistenceStore().request()
  /** Test hook: the e2e suite lowers the snapshot threshold (ADR-0037) to cover it without thousands of events. */
  const snapshotSettings = (): { snapshot?: { every: number; lagMs: number } } => {
    try {
      const raw = JSON.parse(localStorage.getItem('retroboard:snapshot') ?? 'null') as {
        every?: unknown
        lagMs?: unknown
      } | null
      return typeof raw?.every === 'number' && typeof raw.lagMs === 'number'
        ? { snapshot: { every: Math.max(200, raw.every), lagMs: Math.max(0, raw.lagMs) } }
        : {}
    } catch {
      return {}
    }
  }
  // Verification of hybrid signatures runs in first-party workers where the browser has them (task 2.5); without one it runs in the page.
  if (typeof Worker !== 'undefined') {
    try {
      installVerifyWorkers(createVerifyWorker, verifyPoolSize(navigator.hardwareConcurrency ?? 2))
    } catch {
      /* no worker: the check runs in the page */
    }
  }
  const ports: Ports = {
    encryptedChannelFactory: (ring, passcode, opts) => (roomId, handlers) =>
      new EncryptedRelayTransport(
        buildWs2Url(config.public.wsUrl as string, roomId, window.location, ring.maxParticipants),
        ring,
        handlers,
        (async () => ({
          contentKey: await deriveRingContentKey(ring, passcode),
          session: await createSessionSigner(undefined, ring.sig === 3),
          agreement: await createSessionAgreement(undefined, ring.pq === true),
          contentKeyFor: (next: KeyRing) => deriveRingContentKey(next, passcode),
          facilitator: ring.facilitatorSecret ? await signerFor(ring.facilitatorSecret, ring.sig !== undefined) : null,
          verifier: ed25519Verifier,
          replica: replicaFor() ?? undefined,
          p2p: opts?.solo ? false : settings.s.p2p,
          ...(opts?.solo ? { WS: LocalRelaySocket as unknown as typeof WebSocket } : {}),
          creator: opts?.creator === true,
          ...snapshotSettings(),
          iceServers: String(config.public.iceServers ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((urls) => ({ urls })),
        }))(),
      ),
    pokerChannel: (ring, passcode, signer, handlers) =>
      new EncryptedRelayTransport(
        buildWs2Url(config.public.wsUrl as string, ring.roomId, window.location),
        ring,
        handlers,
        (async () => ({
          contentKey: await deriveRingContentKey(ring, passcode),
          session: signer,
          facilitator: ring.facilitatorSecret ? signer : null,
          verifier: ed25519Verifier,
          replica: replicaFor() ?? undefined,
          p2p: settings.s.p2p,
          kind: 'poker' as const,
          creator: !!ring.facilitatorSecret,
          iceServers: String(config.public.iceServers ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((urls) => ({ urls })),
        }))(),
      ),
    clipboard: {
      writeText: (text) =>
        navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('clipboard unavailable')),
      writeRich: async (html, text) => {
        if (!navigator.clipboard) throw new Error('clipboard unavailable')
        if (typeof ClipboardItem === 'undefined' || !navigator.clipboard.write)
          return navigator.clipboard.writeText(text)
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ])
      },
    },
    file: { save: download },
    notifier: { notify: push },
    replica,
    vault,
  }
  return { provide: { ports } }
})
