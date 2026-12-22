/**
 * The relay client of the Scrum Poker room (change scrum-poker, ADR-0042). It speaks the real protocol: envelopes of five fields sealed
 * with the room's content key, signed events, `pub` frames through the relay, the history on connect. The room is the shared ledger
 * folded by the replica log (kind `poker`), the cards are opened with the estimation read model and the statistics are the application's.
 * The wire is the board's shared transport (`transport/encrypted.ts`: socket, retry, heartbeat, history, re-upload, the replica and the mesh);
 * this class keeps what is poker: the voter's key, the sealed cards, the round keys, the autopilot and the view.
 */
import {
  type ConsensusLevel,
  consensusLevel,
  digestOf,
  dueReveal,
  itemHistory,
  quickDecision,
  type RoundDigest,
  EventLog,
  openRound,
  type OpenedRound,
  outliers as outliersOf,
  type Outliers,
  parseStoryList,
  roundStatistics,
  sessionPhase,
  sessionSummary,
  type PokerSessionInput,
  type SessionSummary,
  type ChannelHandlers,
  type ConnectionState,
  connectionState,
  type ConnectionStatus,
  type Identity,
  type SignedEvent,
  type SignerPort,
  type Statistics,
  storyBatches,
  SPECIAL_CARDS,
  type SpecialId,
  specialVerdict,
  type SpecialVerdict,
} from '@retroboard/application'
import {
  deriveFacilitatorSeed,
  fromBase64Url,
  openCard,
  openCardPq,
  randomBytes,
  roundHybridKeyPair,
  roundKeyPair,
  roundSeedPq,
  sealCard,
  sealCardPq,
  sign,
  signingKeyPair,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'
import { parseThrow, THROW_EMOJI } from '@retroboard/protocol'
import type { SealedStorage } from '~/adapters/sealed-storage'
import { peerHue } from '~/utils/avatar'
import { seatNames } from '~/poker/people'
import {
  currentRound,
  buildSnapshot,
  type Command,
  type EventBody,
  type RoleBody,
  type KeyRing,
  type Ledger,
  type Peer,
  MAX_SEATS,
  MAX_STORIES,
  type PokerCommand,
  type Round,
  signingRoom,
  type Snapshot,
  steers,
  type StoryInput,
  type DeckLook,
  DEFAULT_VELOCITY,
  type Velocity,
} from '@retroboard/domain'

export type PokerStatus = 'connecting' | 'live' | 'offline' | 'full' | 'board' | 'locked'
export interface SeatView {
  readonly key: string
  readonly name: string
  readonly me: boolean
  readonly moderator: boolean
  /** A seat that does not vote watches (the room has more voters than its cap). */
  readonly voter: boolean
  readonly voted: boolean
  /** The colour of the person's avatar (their profile's, or the one their name gives). */
  readonly hue: number
  /** How the person is reached from here: the dot of the seat; a seat nobody holds right now reads `reconnecting` (away). */
  readonly presence: ConnectionState
  /** The card, once the round is revealed and the ballot opens; never before. */
  readonly card: string | null
  /** Far from the others in a revealed round: the highest or the lowest card that is not the most chosen (K7). */
  readonly outlier: 'highest' | 'lowest' | null
}
/** A story of the list, with what the rounds played on it say. */
export interface StoryView {
  readonly id: string
  readonly title: string
  readonly key: string | null
  /** The issue type and the estimate the issue held when it was imported from Jira, or null. */
  readonly type: string | null
  readonly prior: string | null
  /** The story the next round (or the open one) estimates. */
  readonly current: boolean
  /** The estimate the moderator kept on its last decided round, or null. */
  readonly estimate: string | null
  /** Rounds played on it (a re-vote is a round). */
  readonly rounds: number
}
export interface DeckStyle {
  readonly look: DeckLook
  readonly name?: string
}
export interface RoundView {
  readonly n: number
  readonly revealed: boolean
  readonly revote: boolean
  readonly voted: number
  readonly voters: number
  readonly deck: readonly string[]
  /** The estimate the moderator kept for this round ("Use 5"), shown to everybody; null until then. */
  readonly decided: string | null
  /** How the cards of the round are drawn. */
  readonly look: DeckLook
  /** Time the round opened (hybrid clock, milliseconds) and the seconds it lasts before the reveal; 0 is no countdown (task 3.3). */
  readonly at: number
  readonly countdown: number
}
export interface SpecialPlay {
  readonly id: SpecialId
  readonly names: readonly string[]
}
export interface PokerView {
  readonly status: PokerStatus
  /** May open a round and decide: the moderator, or anybody while the room lets everyone moderate. */
  readonly moderator: boolean
  /** The moderator of the room (the crown): the one who changes the settings and passes the role on. */
  readonly steerer: boolean
  /** The room lets everyone moderate. */
  readonly everyone: boolean
  /** The room's settings of the rhythm (task 3.3): reveal when everyone has voted, the countdown of a new round in seconds, the quick-estimate mode. */
  readonly autoReveal: boolean
  readonly countdown: number
  readonly quick: boolean
  /** The device that may reveal this round: it holds the round key. */
  readonly canReveal: boolean
  readonly seats: readonly SeatView[]
  readonly round: RoundView | null
  /** The list of stories, in the moderator's order; empty for a room that has none. */
  readonly stories: readonly StoryView[]
  /** The moderator of the room (the crown) manages the list; everyone reads it. */
  readonly story: StoryView | null
  /** The Jira site the keys of the stories link to, and the column the estimates are read from and written to (kept in the encrypted room); null when not given. */
  readonly jiraSite: string | null
  readonly estimateField: string | null
  /** The room's theme id, or null for the default theme (change poker-in-retroboard, S2). */
  readonly themeId: string | null
  /** Points per workday and its switch, one conversion for the whole room (change poker-team-velocity). */
  readonly velocity: Velocity
  /** The room's deck now, for the import to say whether the estimates it reads fit it. */
  readonly deck: readonly string[]
  /** How the next round's cards are drawn, and the name the moderator gave the deck (null for none). */
  readonly look: DeckLook
  readonly deckName: string | null
  /** Deck index of my own card in this round. */
  readonly mine: number | null
  /** Whether my seat votes (a late seat of a full room watches). */
  readonly voter: boolean
  /** Statistics of the revealed round; null before the reveal. */
  readonly stats: Statistics | null
  /** The consensus verdict of the revealed round (the four words of the meter); null before the reveal. */
  readonly verdict: ConsensusLevel | null
  /** The lowest and the highest card that are not the most chosen, with who played them; null before the reveal. */
  readonly outliers: Outliers | null
  /** What the special cards of the revealed round say when they carry it (poker-deck-studio S4); null before the reveal. */
  readonly special: SpecialVerdict | null
  /** Who played each special card of the revealed round, in the fixed order of the cards; empty before the reveal. */
  readonly signals: readonly SpecialPlay[]
  /** Voters whose card did not open (a wrong key): a new round repairs it. */
  readonly unreadable: number
  /** The revealed rounds that came before this one on the same item, oldest first (task 3.2). */
  readonly history: readonly RoundDigest[]
  /** What the room estimated so far (task 4.2): its items, the total and the rounds to consensus, and where the room stands. */
  readonly summary: SessionSummary
  readonly phase: 'paused' | 'finished'
  /** Rounds revealed so far: the summary has something to say once there is one. */
  readonly played: number
  /** The links and the connection, for the shared widgets of the room tools (S4). */
  readonly links: { readonly p2p: boolean; readonly peers: number; readonly direct: readonly string[] }
  readonly net: ConnectionStatus
  /** I may change roles (the lead), and the room was closed by its moderator. */
  readonly manageRoles: boolean
  readonly closed: boolean
  /** The moderator removed this seat: its events are ignored by every replica. */
  readonly removed: boolean
  /** The room tools' side of the ledger as a board snapshot (timer, talk turn, chat, presenter, settings), what the shared widgets read (S4). `now` is not part of the comparison. */
  readonly tools: Snapshot
}

/** What the room needs of the shared transport: `EncryptedRelayTransport` is one. */
export interface PokerTransport {
  connect(identity: Identity): void
  close(): void
  sendBody(body: EventBody): boolean
  sendRawLive(body: unknown): void
  sendRename(key: string, name: string): boolean
  /** Role and participant changes signed with the right key (the moderator's, or the facilitator link's for a takeover). */
  sendRole?(change: RoleBody['t'], key: string): boolean
}

export interface PokerClientOptions {
  readonly ring: KeyRing
  readonly name: string
  /** The profile of this browser (hue, persona, look) shown to the others. */
  readonly profile?: Pick<Identity, 'hue' | 'persona' | 'look'>
  /** Cards of the room, chosen on the start page: written by the moderator before the first round. */
  readonly deck?: readonly string[]
  /** How they are drawn and what the deck is called, written with them (change poker-deck-studio, S10). */
  readonly style?: DeckStyle
  /** The theme of the room, written by the moderator after the genesis and the deck (change poker-in-retroboard, S2). */
  readonly themeId?: string
  /** The team's velocity, written by the moderator when it is not the default (change poker-team-velocity). */
  readonly velocity?: Velocity
  /** "Everyone moderates" from the creation page, written with the deck. */
  readonly everyone?: boolean
  /** The shared transport of the room (the content key, the socket and the replica are its business), given this device's signer. A wrong passcode shows as the `locked` status. */
  readonly channel: (signer: SignerPort, handlers: ChannelHandlers) => PokerTransport
  /** Where a voter's key and own card survive a reload of the tab: sealed with the device key, never in clear (change poker-in-retroboard, D11). Optional: without it they stay in memory. */
  readonly sealed?: SealedStorage
  readonly onChange: (view: PokerView) => void
  /** An emoji thrown at the table, by me or by a seat of the room (task 5.2): shown for a moment, never kept. */
  readonly onThrow?: (thrown: { readonly name: string; readonly emoji: string }) => void
}

/** One throw of mine per this many milliseconds: at most 20 in the 10 seconds of the relay's window of 60 live frames. */
const THROW_GAP_MS = 500

export class PokerClient {
  private transport: PokerTransport | null = null
  private status: PokerStatus = 'connecting'
  /** The folded ledger, as the transport last gave it. */
  private ledger: Ledger
  private readonly room: string
  /** The relay answered and the room is known: what only this device can write is written from here on. */
  private synced = false
  /** A story was selected: once the room has folded it, a round that does not belong to it is replaced by a new one (once). */
  private reopenFor: string | null = null
  private peers: readonly Peer[] = []
  private links: { p2p: boolean; peers: number; direct: readonly string[] } = { p2p: false, peers: 0, direct: [] }
  private net: ConnectionStatus = 'connecting'
  private signer: SignerPort | null = null
  private secret: Uint8Array | null = null
  /** Where this device's round keys come from: the facilitator secret, or a key of this tab's own for a person who becomes the moderator later. */
  private roundSecret: Uint8Array | null = null
  private me = ''
  private closed = false
  private lastThrow = 0
  /** The seats of the last view: who played the extreme cards. */
  private explainers: readonly SeatView[] = []
  private opened = new Map<string, { key: string; cards: OpenedRound }>()
  private mine: { round: string; index: number } | null = null
  private readonly sent = new Set<string>()
  private queue: Promise<void> = Promise.resolve()
  private due: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly o: PokerClientOptions) {
    this.room = signingRoom(o.ring)
    this.ledger = new EventLog<SignedEvent>(this.room).ledger
  }

  async start(): Promise<void> {
    const { ring, sealed } = this.o
    // The moderator holds the facilitator link: its key is the genesis key and the round keys come from the same secret on any device.
    // A voter keeps a key of its own for the life of the tab.
    let seed: Uint8Array
    if (ring.facilitatorSecret) {
      this.secret = fromBase64Url(ring.facilitatorSecret)
      seed = await deriveFacilitatorSeed(this.secret!)
    } else {
      const slot = `retroboard:poker:key:${ring.roomId}`
      const kept = await sealed?.read<string | null>(slot, null)
      const found = kept ? fromBase64Url(kept) : null
      seed = found?.length === 32 ? found : randomBytes(32)
      void sealed?.write(slot, toBase64Url(seed))
    }
    this.roundSecret = this.secret ?? seed
    const pair = await signingKeyPair(seed)
    this.me = toBase64Url(pair.publicKey)
    this.signer = {
      publicKey: this.me,
      sign: async (message) => toBase64Url(await sign(pair.privateKey, utf8(message))),
    }
    const kept = await sealed?.read<{ round?: string; index?: number } | null>(
      `retroboard:poker:card:${ring.roomId}`,
      null,
    )
    if (kept && typeof kept.round === 'string' && Number.isInteger(kept.index))
      this.mine = { round: kept.round, index: kept.index! }
    this.transport = this.o.channel(this.signer, {
      onRawLive: (plain) => {
        const thrown = parseThrow(plain)
        const seat = thrown ? this.ledger.poker?.seats.find((x) => x.key === thrown.key) : undefined
        if (thrown && seat && seat.key !== this.me) this.o.onThrow?.({ name: seat.name, emoji: thrown.emoji })
      },
      onSnapshot: (snap) => {
        this.peers = snap.peers
        this.emit()
      },
      onLinks: (l) => {
        this.links = { p2p: l.p2p, peers: l.peers, direct: l.direct ?? [] }
        this.emit()
      },
      onError: () => {},
      onStatus: (s) => this.onTransportStatus(s),
      onAccessDenied: () => this.setStatus('locked'),
      onRoomFull: (full) => {
        if (full) this.setStatus('full')
      },
      onLedger: (ledger) => {
        this.ledger = ledger
        this.enqueue(() => this.onLedger())
      },
    })
    this.transport.connect({ ...this.o.profile, cid: this.me, name: this.o.name, showName: true })
  }

  close(): void {
    this.closed = true
    clearTimeout(this.due)
    this.transport?.close()
  }

  private onTransportStatus(s: Parameters<ChannelHandlers['onStatus']>[0]): void {
    this.net = s
    if (this.closed || this.status === 'locked' || this.status === 'full') return
    if (s === 'open') {
      this.synced = true
      this.setStatus('live')
      this.enqueue(() => this.settle())
    } else if (s === 'reconnecting') {
      this.synced = false
      this.setStatus('offline')
    } else if (s === 'connecting' || s === 'waiting') this.setStatus('connecting')
  }

  private async reopen(): Promise<void> {
    const id = this.reopenFor
    if (id === null || this.ledger.poker?.story !== id) return
    this.reopenFor = null
    if (this.round?.story !== id && this.roundSecret)
      await this.send_(await this.roundStart(`r${this.ledger.poker!.rounds.length + 1}`, false))
  }

  /** The room changed: open the ballots a reveal published, show the view, then write what only this device can write. */
  private async onLedger(): Promise<void> {
    await this.openRevealed()
    await this.reopen()
    this.emit()
    if (this.synced) await this.settle()
  }

  private get round(): Round | undefined {
    return this.ledger.poker ? currentRound(this.ledger.poker) : undefined
  }
  /** Whether this device steers the room now (the crown, a delegate), by the same rule as every replica. */
  private get steerer(): boolean {
    return steers(this.ledger, this.me)
  }
  /** Whether it may open a round and decide: the moderator, or anybody when the room lets everyone moderate. */
  private get canOpen(): boolean {
    return this.steerer || !!this.ledger.poker?.everyone
  }
  private get seat() {
    return this.ledger.poker?.seats.find((s) => s.key === this.me)
  }

  /** Picks (or changes) my card before the reveal. */
  vote(index: number): void {
    const round = this.round
    if (
      !round ||
      round.revealKey !== null ||
      !this.seat?.voter ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= round.deck.length
    )
      return
    this.mine = { round: round.id, index }
    void this.o.sealed?.write(`retroboard:poker:card:${this.o.ring.roomId}`, this.mine)
    this.emit()
    this.enqueue(async () =>
      this.send_({ t: 'vote.seal', round: round.id, sealed: await this.sealCard_(round.pub, index) }),
    )
  }

  /** The device that opened the round shows every card at once, by publishing the private half of the round key. */
  reveal(): void {
    const round = this.round
    if (!round || round.revealKey !== null || !this.roundSecret || round.opener !== this.me) return
    this.enqueue(async () => this.send_({ t: 'round.reveal', round: round.id, key: await this.revealKey_(round.id) }))
  }

  /** Moderator: gives the floor to the first person who played the highest or the lowest card of the revealed round ("please explain"), turning the talk mode on when it is off. */
  explain(kind: 'highest' | 'lowest'): void {
    const seat = this.explainers.find((s) => s.outlier === kind)
    if (!this.canOpen || !seat) return
    if (this.ledger.board.settings.talkMode === 'off') this.sendCommand({ t: 'settings.update', talkMode: 'ring' })
    this.sendCommand({ t: 'talk.assign', speaker: seat.key, label: seat.name })
  }

  /** Moderator: keeps a card of the deck as the estimate of the revealed round, once. The ledger refuses a second one and every other replica ignores a non-moderator. */
  decide(card: string): void {
    const round = this.round
    if (!round || round.revealKey === null || round.decided !== null || !this.canOpen || !round.deck.includes(card))
      return
    this.enqueue(async () => this.send_({ t: 'estimate.decide', round: round.id, card }))
  }

  /** Moderator: a new round with its own key; `revote` votes again on the same item. */
  nextRound(revote = false): void {
    if (!this.roundSecret || !this.canOpen) return
    this.enqueue(async () =>
      this.send_(await this.roundStart(`r${(this.ledger.poker?.rounds.length ?? 0) + 1}`, revote)),
    )
  }

  /** Rounds in which the deck was already changed: a room hears at most one `settings.update` and one `deck.style` a round (change poker-deck-studio, S8). */
  private readonly deckChanged = new Set<number>()

  /**
   * Moderator: another deck for the next rounds, the cards and then how they are drawn. A round in progress keeps its own deck and look (frozen when it
   * opened); `startNew` opens a new round at once, for a round nobody has voted in. False when this seat may not, or the deck was already changed this round.
   */
  setDeck(cards: readonly string[], style: DeckStyle, startNew = false): boolean {
    const at = this.ledger.poker?.rounds.length ?? 0
    if (!this.steerer || this.deckChanged.has(at)) return false
    this.deckChanged.add(at)
    this.enqueue(async () => {
      await this.send_({ t: 'settings.update', deck: [...cards] })
      await this.send_({ t: 'deck.style', ...style })
    })
    if (startNew) this.nextRound()
    return true
  }

  /** Moderator: adds one story (a title the moderator typed). */
  addStory(title: string): void {
    if (!this.steerer || !title.trim() || (this.ledger.poker?.stories.length ?? 0) >= MAX_STORIES) return
    this.enqueue(async () => this.send_({ t: 'story.add', id: this.storyId(), title: title.trim() }))
  }

  /** Moderator: adds a pasted list, one story per line, in batches the room accepts. The stories past the cap of the list are left out. */
  importStories(text: string): number {
    if (!this.steerer) return 0
    const room = MAX_STORIES - (this.ledger.poker?.stories.length ?? 0)
    const parsed = parseStoryList(text)
      .slice(0, Math.max(0, room))
      .map((p) => ({ id: this.storyId(), title: p.title, ...(p.key ? { key: p.key } : {}) }))
    for (const stories of storyBatches(parsed)) this.enqueue(async () => this.send_({ t: 'story.import', stories }))
    return parsed.length
  }

  /** Moderator: the story the room estimates. A round that already has cards (or was shown) stays with its story: a new round opens for the one chosen. */
  selectStory(id: string): void {
    if (!this.steerer || !this.ledger.poker?.stories.some((x) => x.id === id)) return
    this.reopenFor = id
    this.enqueue(async () => {
      await this.send_({ t: 'story.select', id })
    })
  }

  /** Moderator: the next story of the list after the selected one; false when there is none. */
  hasNextStory(): boolean {
    const poker = this.ledger.poker
    const at = poker?.stories.findIndex((x) => x.id === poker.story) ?? -1
    return !!poker && at !== -1 && at < poker.stories.length - 1
  }

  nextStory(): void {
    const poker = this.ledger.poker
    if (!poker || !this.hasNextStory()) return
    this.selectStory(poker.stories[poker.stories.findIndex((x) => x.id === poker.story) + 1]!.id)
  }

  editStory(id: string, title: string, key: string | null): void {
    if (!this.steerer || !title.trim()) return
    this.enqueue(async () => this.send_({ t: 'story.edit', id, title: title.trim(), ...(key ? { key } : {}) }))
  }

  removeStory(id: string): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'story.remove', id }))
  }

  moveStory(id: string, to: number): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'story.move', id, to }))
  }

  /** Moderator: the stories of a Jira import, in the batches the room accepts. The plan has already left out what the cap of the list does not hold. */
  importIssues(stories: readonly StoryInput[]): void {
    if (!this.steerer) return
    for (const batch of storyBatches(stories))
      this.enqueue(async () => this.send_({ t: 'story.import', stories: batch }))
  }

  /** Moderator: the Jira site and the estimate column of the room (null clears one, undefined leaves it); the deck of the room when the import proposed one. */
  setJira(settings: { jiraSite?: string | null; estimateField?: string | null; deck?: readonly string[] }): void {
    if (!this.steerer) return
    const { jiraSite, estimateField, deck } = settings
    this.enqueue(async () =>
      this.send_({
        t: 'settings.update',
        ...(jiraSite !== undefined ? { jiraSite } : {}),
        ...(estimateField !== undefined ? { estimateField } : {}),
        ...(deck ? { deck: [...deck] } : {}),
      }),
    )
  }

  /** A new id for a story the caller builds (the import dialog). */
  newStoryId(): string {
    return this.storyId()
  }

  private storyId(): string {
    return toBase64Url(randomBytes(9))
  }

  /** A card sealed to the round key: hybrid (X25519 and ML-KEM-1024) in a post-quantum room, X25519 in an older one. Never mixed: the room decides. */
  private sealCard_(roundPub: string, index: number): Promise<string> {
    return this.o.ring.pq
      ? sealCardPq(roundPub, this.o.ring.roomId, this.me, index)
      : sealCard(roundPub, this.o.ring.roomId, this.me, index)
  }

  /** What the reveal publishes: the 32-byte seed of the hybrid round key, or the private half of the X25519 round key. */
  private async revealKey_(round: string): Promise<string> {
    return this.o.ring.pq
      ? toBase64Url(await roundSeedPq(this.roundSecret!, this.o.ring.roomId, round))
      : toBase64Url((await roundKeyPair(this.roundSecret!, this.o.ring.roomId, round)).privateKey)
  }

  private openCard_(revealKey: string, roundPub: string, voter: string, sealed: string): Promise<number | null> {
    return this.o.ring.pq
      ? openCardPq(revealKey, this.o.ring.roomId, voter, sealed)
      : openCard(revealKey, roundPub, this.o.ring.roomId, voter, sealed)
  }

  private async roundStart(id: string, revote: boolean): Promise<PokerCommand> {
    const pub = this.o.ring.pq
      ? toBase64Url((await roundHybridKeyPair(this.roundSecret!, this.o.ring.roomId, id)).bundle)
      : toBase64Url((await roundKeyPair(this.roundSecret!, this.o.ring.roomId, id)).publicKey)
    return revote ? { t: 'round.start', round: id, pub, revote } : { t: 'round.start', round: id, pub }
  }

  /** Moderator: the role passes to another seat (free after a reveal; in the middle of a round the new moderator opens the round again, see `settle`). */
  transfer(to: string): void {
    if (!this.steerer || to === this.me || !this.seat || !this.ledger.poker?.seats.some((s) => s.key === to)) return
    this.enqueue(() => this.publish({ t: 'role.handover', key: to }))
  }

  /** A role or participant change (hide, remove, delegate, take over); false when it cannot be sent. */
  sendRole(change: RoleBody['t'], key: string): boolean {
    return this.transport?.sendRole?.(change, key) ?? false
  }

  /** Moderator: another name for a seat as the shared menu asks for it. */
  sendRename(key: string, name: string): boolean {
    return this.steerer && !!name.trim() && (this.transport?.sendRename(key, name.trim()) ?? false)
  }

  /** Moderator: the room's theme, imposed on every seat. */
  setTheme(themeId: string): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'room.theme', themeId }))
  }

  /** Moderator: the velocity of the room, in points per workday, and its switch. */
  setVelocity(velocity: Velocity): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'room.velocity.set', ...velocity }))
  }

  /** Moderator: another name for a seat (the room shows it in place of the one the person gave). */
  rename(key: string, name: string): void {
    if (!this.steerer || !name.trim()) return
    this.transport?.sendRename(key, name.trim())
  }

  /** Moderator: lets everyone open rounds and decide, or takes it back. */
  setEveryone(everyone: boolean): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'settings.update', everyone }))
  }

  /** Moderator: the rhythm of the room: reveal when everyone has voted, the countdown of the next rounds (seconds, 0 for none), the quick-estimate mode. */
  setRhythm(settings: { autoReveal?: boolean; countdown?: number; quick?: boolean }): void {
    if (!this.steerer) return
    this.enqueue(async () => this.send_({ t: 'settings.update', ...settings }))
  }

  /**
   * What this device does by itself after each change (task 3.3), and only if it opened the round: it reveals when everyone has voted (auto-reveal)
   * or when the countdown is over, and in quick-estimate mode it keeps the card a unanimous round played and opens the next story. Each is sent once.
   */
  private autopilot(): void {
    const poker = this.ledger.poker
    const round = this.round
    clearTimeout(this.due)
    if (!poker || !round || round.opener !== this.me || !this.roundSecret || !this.canOpen) return
    const cards = this.opened.get(round.id)?.cards
    if (round.revealKey === null) {
      const voters = poker.seats.filter((x) => x.voter)
      const clock = {
        revealed: false,
        voted: voters.filter((x) => x.key in round.ballots).length,
        voters: voters.length,
        cards: Object.keys(round.ballots).length,
        autoReveal: poker.autoReveal,
        countdown: round.countdown,
        openedAt: round.at,
      }
      if (dueReveal(clock, Date.now())) {
        if (!this.sent.has(`auto:${round.id}`)) {
          this.sent.add(`auto:${round.id}`)
          this.reveal()
        }
      } else if (round.countdown > 0) {
        // Wake up at the end of the countdown (and again for a late card if nobody had voted by then).
        this.due = setTimeout(() => this.emit(), Math.max(0, round.at + round.countdown * 1000 - Date.now()) + 50)
      }
      return
    }
    if (!poker.quick || round.decided !== null || !cards || this.sent.has(`quick:${round.id}`)) return
    const card = quickDecision(roundStatistics(round.deck, Object.values(cards.picks)))
    if (card === null || !round.deck.includes(card)) return
    this.sent.add(`quick:${round.id}`)
    this.decide(card)
    this.nextStory()
  }

  private send_(cmd: PokerCommand): Promise<void> {
    return this.publish({ t: 'poker', cmd })
  }

  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch(() => {
      /* a failed job must not block the next ones */
    })
  }

  private setStatus(status: PokerStatus): void {
    if (this.status === status) return
    this.status = status
    this.emit()
  }

  /** What only I can write and the room still lacks: the genesis, the deck and the first round (moderator), my seat. Idempotent: it reads the ledger. */
  private async settle(): Promise<void> {
    await this.settleRoom()
    await this.resendCard()
  }

  private async settleRoom(): Promise<void> {
    const { poker } = this.ledger
    // Each is tried once: an event the fold refuses (a full room) must not be written again for ever.
    if (this.ledger.kind !== 'poker' || !poker) return
    if (!this.seat && !this.sent.has('seat')) {
      this.sent.add('seat')
      await this.send_({ t: 'seat.join', name: this.o.name })
    }
    if (!this.sent.has('self')) {
      this.sent.add('self')
      await this.publish({ t: 'participant.self', name: this.o.name })
    }
    await this.restartAfterTransfer()
    if (!this.secret || this.me !== this.ledger.lead || poker.rounds.length > 0) return
    if (this.o.deck && !this.sent.has('settings')) {
      this.sent.add('settings')
      await this.send_({ t: 'settings.update', deck: [...this.o.deck], ...(this.o.everyone ? { everyone: true } : {}) })
      if (this.o.style) await this.send_({ t: 'deck.style', ...this.o.style })
    }
    if (this.o.themeId && !this.sent.has('theme')) {
      this.sent.add('theme')
      await this.send_({ t: 'room.theme', themeId: this.o.themeId })
    }
    const v = this.o.velocity
    if (v && (v.pointsPerDay !== DEFAULT_VELOCITY.pointsPerDay || !v.enabled) && !this.sent.has('velocity')) {
      this.sent.add('velocity')
      await this.send_({ t: 'room.velocity.set', pointsPerDay: v.pointsPerDay, enabled: v.enabled })
    }
    if (!this.sent.has('round')) {
      this.sent.add('round')
      await this.send_(await this.roundStart('r1', false))
    }
  }

  /** The role moved in the middle of a round: the round key stayed with its opener, so the new moderator opens the round again, once, and the voters choose again. */
  private async restartAfterTransfer(): Promise<void> {
    const round = this.round
    if (
      !round ||
      round.revealKey !== null ||
      round.opener === this.me ||
      !this.steerer ||
      !this.roundSecret ||
      this.ledger.poker?.everyone
    )
      return
    const holder = this.ledger.poker?.seats.find((s) => s.key === round.opener)
    if (!holder || steers(this.ledger, holder.key) || this.sent.has(`restart:${round.id}`)) return
    this.sent.add(`restart:${round.id}`)
    await this.send_(await this.roundStart(`r${this.ledger.poker!.rounds.length + 1}`, true))
  }

  /** My card kept in the tab (a reload) when the room no longer holds it: the relay forgets a room nobody is in, so it is sealed and sent again, once. */
  private async resendCard(): Promise<void> {
    const round = this.round
    const kept = this.mine
    if (
      !round ||
      !kept ||
      kept.round !== round.id ||
      round.revealKey !== null ||
      !this.seat?.voter ||
      this.me in round.ballots ||
      kept.index >= round.deck.length ||
      this.sent.has(`vote:${round.id}`)
    )
      return
    this.sent.add(`vote:${round.id}`)
    await this.send_({ t: 'vote.seal', round: round.id, sealed: await this.sealCard_(round.pub, kept.index) })
  }

  /** Every replica opens the ballots of a revealed round itself, with the key the reveal published. */
  private async openRevealed(): Promise<void> {
    for (const round of this.ledger.poker?.rounds ?? []) {
      if (round.revealKey === null || this.opened.get(round.id)?.key === round.revealKey) continue
      const cards = await openRound(round, (r, voter, sealed) => this.openCard_(r.revealKey!, r.pub, voter, sealed))
      this.opened.set(round.id, { key: round.revealKey, cards })
    }
  }

  private publish(body: EventBody): Promise<void> {
    this.transport?.sendBody(body)
    return Promise.resolve()
  }

  /** A board command of the shared allowlist (a chat line, the timer), signed as mine and carrying my name; false when the room is not connected. */
  sendCommand(cmd: Command): boolean {
    return this.transport?.sendBody({ t: 'cmd', cmd, name: this.o.name, showName: true }) ?? false
  }

  /** Throws an emoji of the fixed list at the table: a live frame sealed with the room key, not an event (nothing is signed, logged or kept). */
  throwEmoji(emoji: string): void {
    const now = Date.now()
    if (!(THROW_EMOJI as readonly string[]).includes(emoji) || !this.seat || now - this.lastThrow < THROW_GAP_MS) return
    this.lastThrow = now
    this.transport?.sendRawLive({ t: 'throw', key: this.me, emoji })
    this.o.onThrow?.({ name: this.seat.name, emoji })
  }

  /** The avatar colour and the connection dot of a seat, from the live presence of the shared transport. */
  private presenceOf(key: string, name: string): { hue: number; presence: ConnectionState } {
    const peer = this.peers.find((p) => p.key === key)
    const input = { direct: this.links.direct, status: this.net, p2p: this.links.p2p }
    return {
      hue: peerHue({ hue: peer?.hue, name }),
      presence:
        key === this.me
          ? connectionState({ ...input, me: true })
          : peer?.conn === undefined
            ? 'reconnecting'
            : connectionState({ ...input, me: false, conn: peer.conn }),
    }
  }

  /** The page is told of a view only when it differs from the last one: presence and link frames come often and would redraw the hand under a press. */
  private last = ''
  private shown(view: PokerView): void {
    const key = JSON.stringify(view, (k, v) => (k === 'now' ? undefined : v))
    if (key === this.last) return
    this.last = key
    this.o.onChange(view)
  }

  /** The session as the exporters read it (task 4.1): the stories, the rounds with their statistics and, once ballots are open, who played what. Computed here, on this device. */
  sessionInput(title: string, date: string): PokerSessionInput {
    const poker = this.ledger.poker
    const seats = poker?.seats ?? []
    const names = new Map(seats.map((s) => [s.key, s.name]))
    return {
      title,
      date,
      deck: poker?.deck ?? [],
      estimateField: poker?.estimateField ?? null,
      participants: seats.filter((s) => s.voter).length,
      stories: (poker?.stories ?? []).map(({ id, title: name, key }) => ({ id, title: name, key })),
      rounds: (poker?.rounds ?? []).map((r) => {
        const cards = this.opened.get(r.id)?.cards
        const open = r.revealKey !== null && cards
        return {
          story: r.story,
          revote: r.revote,
          decided: r.decided,
          stats: open ? roundStatistics(r.deck, Object.values(cards.picks)) : null,
          cards: open
            ? Object.entries(cards.picks).map(([key, i]) => ({ voter: names.get(key) ?? '?', card: r.deck[i]! }))
            : null,
        }
      }),
    }
  }

  private emit(): void {
    // A reveal whose ballots are not opened yet is shown once they are (`onLedger` opens them, then shows): the page never says "revealed" without the cards.
    if (
      (this.ledger.poker?.rounds ?? []).some((r) => r.revealKey !== null && this.opened.get(r.id)?.key !== r.revealKey)
    )
      return
    const { poker, kind, lead } = this.ledger
    const round = this.round
    const cards = round ? this.opened.get(round.id)?.cards : undefined
    const named = seatNames(poker?.seats ?? [], this.ledger.selfNames, this.ledger.names)
    const played = (poker?.seats ?? []).map((s) => {
      const index = cards?.picks[s.key]
      return {
        seat: { ...s, name: named.get(s.key)! },
        card: index === undefined ? null : round!.deck[index]!,
      }
    })
    const stats =
      round && round.revealKey !== null && cards ? roundStatistics(round.deck, Object.values(cards.picks)) : null
    const far = stats
      ? outliersOf(
          stats,
          played.flatMap((p) => (p.card === null ? [] : [{ voter: p.seat.name, card: p.card }])),
        )
      : null
    const seats: SeatView[] = played.map(({ seat: s, card }) => ({
      key: s.key,
      name: s.name,
      me: s.key === this.me,
      moderator: s.key === lead,
      voter: s.voter,
      voted: !!round && s.key in round.ballots,
      card,
      ...this.presenceOf(s.key, s.name),
      outlier:
        card !== null && far?.highest?.card === card
          ? 'highest'
          : card !== null && far?.lowest?.card === card
            ? 'lowest'
            : null,
    }))
    this.explainers = seats
    const stories: StoryView[] = (poker?.stories ?? []).map((x) => {
      const played = poker!.rounds.filter((r) => r.story === x.id)
      return {
        id: x.id,
        title: x.title,
        key: x.key,
        type: x.type,
        prior: x.prior,
        current: x.id === poker?.story,
        estimate: played.reduce<string | null>((card, r) => r.decided ?? card, null),
        rounds: played.length,
      }
    })
    const all = poker?.rounds ?? []
    const history = itemHistory(
      all.map((r) => r.revote),
      all.length - 1,
    ).flatMap((i): RoundDigest[] => {
      const before = all[i]!
      const opened = this.opened.get(before.id)?.cards
      return before.revealKey !== null && opened
        ? [digestOf(i + 1, roundStatistics(before.deck, Object.values(opened.picks)), before.decided)]
        : []
    })
    const summary = sessionSummary(
      all.map((r) => {
        const opened = this.opened.get(r.id)?.cards
        return {
          story: r.story,
          revote: r.revote,
          decided: r.decided,
          consensus:
            r.revealKey !== null && opened ? roundStatistics(r.deck, Object.values(opened.picks)).consensus : null,
        }
      }),
    )
    const phase = sessionPhase(stories.length ? stories.map((x) => x.estimate) : summary.items.map((i) => i.estimate))
    const voters = seats.filter((s) => s.voter).length
    const revealed = !!round && round.revealKey !== null
    const status: PokerStatus =
      this.ledger.facilitatorKey !== null && kind !== 'poker'
        ? 'board'
        : kind === 'poker' && this.sent.has('seat') && !this.seat
          ? poker!.seats.length >= MAX_SEATS
            ? 'full'
            : 'connecting'
          : this.status
    this.shown({
      status,
      moderator: this.canOpen,
      steerer: this.steerer,
      everyone: !!poker?.everyone,
      autoReveal: !!poker?.autoReveal,
      countdown: poker?.countdown ?? 0,
      quick: !!poker?.quick,
      canReveal: !!round && !revealed && !!this.roundSecret && round.opener === this.me,
      stories,
      story: stories.find((x) => x.current) ?? null,
      jiraSite: poker?.jiraSite ?? null,
      estimateField: poker?.estimateField ?? null,
      themeId: poker?.themeId ?? null,
      velocity: poker?.velocity ?? DEFAULT_VELOCITY,
      deck: poker?.deck ?? [],
      look: poker?.look ?? 'plain',
      deckName: poker?.deckName ?? null,
      seats,
      mine: round && this.mine?.round === round.id ? this.mine.index : null,
      voter: !!this.seat?.voter,
      unreadable: cards?.unreadable.length ?? 0,
      history,
      summary,
      phase,
      played: all.filter((r) => r.revealKey !== null).length,
      links: this.links,
      net: this.net,
      manageRoles: this.me === this.ledger.lead,
      closed: !!this.ledger.board.settings.destroyed,
      removed: this.ledger.removed.includes(this.me),
      tools: buildSnapshot(this.ledger.board, { cid: this.me, moderator: this.steerer }, [...this.peers], Date.now(), {
        ...this.ledger.selfNames,
        ...this.ledger.names,
      }),
      round: round
        ? {
            n: poker!.rounds.length,
            look: round.look,
            revealed,
            revote: round.revote,
            voted: Object.keys(round.ballots).length,
            voters,
            deck: round.deck,
            decided: round.decided,
            at: round.at,
            countdown: round.countdown,
          }
        : null,
      stats,
      verdict: stats ? consensusLevel(stats) : null,
      outliers: far,
      special: stats ? specialVerdict(stats) : null,
      signals: stats
        ? SPECIAL_CARDS.flatMap(({ token, id }) => {
            const names = played.filter((p) => p.card === token).map((p) => p.seat.name)
            return names.length ? [{ id, names }] : []
          })
        : [],
    })
    this.autopilot()
  }
}
