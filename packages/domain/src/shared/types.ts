import type { AgendaState } from '../facilitation/agenda'

export interface Column {
  id: string
  title: string
  subtitle: string
  icon: string
  /** Default sticky colour (index into the palette) of the notes written in this column. */
  color?: number
  /** Hidden by a facilitator for a while (change column-visibility). Shown again by the closing phase in the snapshot. */
  hidden?: boolean
  /** Votes are refused on this column when false (change column-voting-scope). Absent: votable, like boards created before. */
  votable?: boolean
}

export interface Group {
  id: string
  columnId: string
  /** null: the UI falls back to the first note's text, like RetroTool. */
  title: string | null
  /** Votes cast on the cluster as one idea (a client id per vote; repeats allowed). Never leaves the server. */
  voters: string[]
  /** Down votes of the up and down vote style (change up-down-votes): `voters` then holds the ups. Absent: none. */
  downVoters?: string[]
  /** Frozen by a facilitator: read only until unfrozen (change note-freeze). */
  frozen?: boolean
  /** Pinned at the top of its column: time of the pin, which is the pin order (change note-pin). */
  pinned?: number
}

export interface NoteRecord {
  id: string
  columnId: string
  text: string
  /** Index into the theme note palette. */
  color: number
  /** Display name chosen by the author, or null for anonymous. */
  author: string | null
  /** Never leaves the server. */
  ownerCid: string
  groupId: string | null
  /** Client ids that voted. Never leaves the server. */
  voters: string[]
  /** Down votes of the up and down vote style (change up-down-votes): `voters` then holds the ups. Absent: none. */
  downVoters?: string[]
  createdAt: number
  /** Frozen by a facilitator: read only until unfrozen (change note-freeze). */
  frozen?: boolean
  /** Pinned at the top of its column: time of the pin, which is the pin order (change note-pin). */
  pinned?: number
  /** Text changed after publishing (change edit-published-notes). */
  edited?: true
  /** Written through an agent session of its author (change agents-first-class). Absent: written by a human. */
  agent?: true
  /** An invited agent's idea waiting for a facilitator: others do not see it (change agent-feedback-and-timeboxed-sessions). */
  pending?: true
}

export type ActionStatus = 'todo' | 'doing' | 'done' | 'blocked' | 'dropped'

export interface ActionStatusChange {
  status: ActionStatus
  at: number
}

export interface ActionItem {
  id: string
  text: string
  owner: string
  /** Kept equal to status === 'done' for checkbox mode and older clients. */
  done: boolean
  status: ActionStatus
  /** Status changes, oldest first (the creation status included). */
  history: ActionStatusChange[]
  /** ISO date (YYYY-MM-DD) or null. */
  due: string | null
  /** Carried over from a previous retro: its title, else null. */
  carriedFrom: string | null
  /** Note or group the action was created from; cleared when that note or group is gone. */
  sourceNote?: string
  /** Added through an agent session of its author (change agents-first-class). Absent: added by a human. */
  agent?: true
  createdAt: number
}

export interface TimerState {
  running: boolean
  /** Epoch ms (server clock) when the timer ends, if running. */
  endsAt: number
  /** Remaining ms when paused or idle. */
  remaining: number
  /** Last configured length, used by reset. */
  length: number
}

export type DisplayScale = 'small' | 'normal' | 'large'
export const DISPLAY_SCALES: readonly DisplayScale[] = ['small', 'normal', 'large']

export type VoteStyle = 'dots' | 'updown'

export interface BoardSettings {
  title: string
  voteLimit: number
  /** Votes one person may put on the same item (1 to voteLimit). */
  maxVotesPerItem: number
  /** What can be voted on. With clusters votable, notes inside a cluster are not voted separately. */
  votable: 'notes' | 'clusters' | 'both'
  /** Vote style (change up-down-votes): dots with a budget (default, absent) or one up or down per idea. Fixed once a vote exists. */
  voteStyle?: VoteStyle
  /** Counts hidden from everyone but their own votes until voting closes ("hidden counts"). */
  secretVoting: boolean
  /** Voting phase over: no more votes, hidden counts are revealed to everyone at once. */
  votingClosed: boolean
  /** Sealed ballot (change voting-v2-and-ranking): votes are sealed to `ballotKey` and counted by its holder. Implies hidden counts. */
  sealedBallot?: boolean
  /** Public ballot key of the round (X25519, base64url). Present when `sealedBallot` is on. */
  ballotKey?: string
  /** The facilitator published the signed tally of the sealed ballots. */
  sealedRevealed?: boolean
  /** Voting feature on or off for the whole board (chosen at creation); absent means on. */
  votingEnabled?: boolean
  locked: boolean
  /** May ideas written by agents be voted on (change retro-mcp-and-agent-sessions)? Absent: no. */
  agentVotes?: boolean
  /** Facilitator policy: may participants let AI agents in their browser use this board (WebMCP)? */
  browserAgentsAllowed: boolean
  /** Action status: a checkbox, or the workflow To do, In progress, Done, Blocked, Dropped. */
  actionMode: 'checkbox' | 'workflow'
  /** Facilitation open to everyone: privileged commands are accepted from any participant (encrypted boards). */
  openFacilitation: boolean
  themeId: string
  templateId: string | null
  /** False until the first participant picks a template and theme (board.init). */
  initialized: boolean
  /** Talk time: off, a ring around the speaker, or start/finish popups. */
  talkMode: 'off' | 'ring' | 'popup'
  /** Budget of one speaking turn. */
  talkBudgetMs: number
  /** Participants may take the floor themselves. */
  talkSelfStart: boolean
  /** Set by `board.destroy`: the board is closed for good, every later event is ignored. */
  destroyed: boolean
  /** Arrivals and departures also pop up as toasts (always in the activity feed). Absent on older boards: on. */
  announceArrivals?: boolean
  /** Publishing ideas also pops up one toast per batch (change publish-announcements; always listed in the activity feed). Absent on older boards: off. */
  announcePublish?: boolean
  /** Collapse the writing areas when the agenda goes back before Write (change phase-transition-guidance). Absent on older boards: on. */
  hideWritingOnReturn?: boolean
  /** The phase bar under the toolbar; absent means shown (change column-defaults-and-collapse). */
  progressBar?: boolean
  /** Longest note text accepted, NOTE_TEXT_MIN..LIMITS.noteText (facilitator setting). */
  noteMaxLength: number
  /** Display for the whole room (facilitator setting, change board-layout-v2): post-it width and text size. Absent: normal. */
  noteSize?: DisplayScale
  noteText?: DisplayScale
  /** Language the board was created in (board.init); absent on older boards. Picks the room words. */
  locale?: 'fr' | 'en'
}

/** One line of the board chat (change board-chat). `name` is null when the author posts anonymously. */
export interface ChatMessage {
  id: string
  /** Gone from a removed message (change chat-message-controls): a tombstone holds neither author nor text. */
  cid?: string
  name?: string | null
  at: number
  text?: string
  /** The author changed the text after posting. */
  edited?: true
  /** Tombstone: who removed the message, the author or a facilitator. */
  removed?: 'author' | 'moderator'
}

export interface SnapshotChatMessage {
  id: string
  name: string | null
  mine: boolean
  at: number
  text: string
  edited?: true
  removed?: 'author' | 'moderator'
}

/** One sealed vote: who cast it (public, it is what makes the per-person budget checkable) and the ciphertext. */
export interface SealedBallot {
  cid: string
  sealed: string
}

export interface BoardState {
  settings: BoardSettings
  columns: Column[]
  notes: Record<string, NoteRecord>
  groups: Record<string, Group>
  actions: Record<string, ActionItem>
  timer: TimerState
  /** Time-boxed agenda, or null for a free-form retro (the plain timer). */
  agenda: AgendaState | null
  /** Speaking turns and time spoken per participant. */
  talk: TalkState
  /** "Reveal all": every client publishes its own drafts when the clock passes `endsAt`. */
  reveal?: { endsAt: number } | null
  /** ROTI scores 1..5 by participant id (change retro-report). */
  roti?: Record<string, number>
  /** Chat messages, oldest first, at most CHAT_MAX_MESSAGES (change board-chat). */
  chat?: ChatMessage[]
  /** Column the facilitator opened for writing, others are masked (change ux-irritants-wave-3). Null or absent: all open. */
  turn?: string | null
  /** Who started the presentation view, announced to the room (change toast-notifications-v2). */
  presenting?: { cid: string; name: string | null; at: number } | null
  /** Sealed ballots in log order (change voting-v2-and-ranking). Never part of a snapshot. */
  sealed?: SealedBallot[]
}

export interface Actor {
  cid: string
  name: string | null
  showName: boolean
  /** Facilitator or co-facilitator: may edit any published note (change edit-published-notes). */
  moderator?: boolean
  /** The author declared an agent session (`participant.kind`) before this command (change agents-first-class). */
  agent?: true
  /** The author is an agent invited by a facilitator: what it writes waits for approval (change agent-feedback-and-timeboxed-sessions). */
  invited?: true
}

export interface ReduceContext {
  now: number
  newId: () => string
}

/** What changed, so the repository only writes what it must. */
export interface Dirty {
  meta: boolean
  notes: string[]
  groups: string[]
  actions: string[]
  /** Delete everything before writing (template switch, reset). */
  wipe: boolean
}

export type ErrorCode =
  | 'locked'
  | 'not-found'
  | 'forbidden'
  | 'vote-limit'
  | 'limit-reached'
  | 'not-empty'
  | 'last-column'
  | 'invalid'
  | 'same-column-required'
  | 'voting-closed'
  | 'not-votable'
  | 'item-limit'
  | 'phase'
  | 'frozen'

export type Outcome = { ok: true; state: BoardState; dirty: Dirty } | { ok: false; error: ErrorCode }

/** What a client receives. Voter identities, owner ids and secret counts are removed. */
export interface SnapshotNote {
  id: string
  columnId: string
  text: string
  color: number
  author: string | null
  groupId: string | null
  /** null while hidden counts hide them. In the up and down style: the score (ups minus downs). */
  votes: number | null
  /** Up and down style only: ups and downs, null while hidden counts hide them. */
  ups?: number | null
  downs?: number | null
  /** Up and down style only: my choice on this idea. */
  myChoice?: 'up' | 'down' | null
  voted: boolean
  /** How many of my votes are on this note. */
  myVotes: number
  /** False when the note cannot get votes (inside a votable cluster, or notes not votable). */
  votable: boolean
  mine: boolean
  createdAt: number
  /** Frozen on its own or through its cluster: read only (change note-freeze). Absent when not frozen. */
  frozen?: boolean
  /** Pin order (time of the pin) when pinned at the top of the column (change note-pin). */
  pinned?: number
  /** Text changed after publishing. */
  edited?: true
  /** Written through an agent session: shown with an agent badge (change agents-first-class). */
  agent?: true
  /** Waiting for a facilitator's approval; only the facilitators and its author receive it. */
  pending?: true
}

/** A cluster as clients see it: counts only, never voter ids. */
export interface SnapshotGroup {
  id: string
  columnId: string
  title: string | null
  /** Cluster score: its own votes plus votes its notes received; null while counts are hidden. */
  votes: number | null
  ups?: number | null
  downs?: number | null
  myChoice?: 'up' | 'down' | null
  myVotes: number
  votable: boolean
  frozen?: boolean
  pinned?: number
}

export interface Peer {
  name: string | null
  me: boolean
  /** Encrypted boards: role and session key of this participant (absent on legacy boards). */
  role?: 'facilitator' | 'co-facilitator' | 'participant'
  key?: string
  hidden?: boolean
  /** The facilitator set this display name (shown with a hint). */
  renamed?: boolean
  /** Relay connection id, to match live presence (cursors, focus). Not stable across reconnects. */
  conn?: string
  /** Avatar hue (0-359) the participant chose in the profile; display only, absent on older clients. */
  hue?: number
  /** Persona avatar id the participant picked; display only, absent when it follows the colour. */
  persona?: string
  /** How this participant chose to appear: 'icon-name', 'name', 'icon' or 'anonymous' (absent on older clients). */
  look?: string
  /** Acting through an agent (WebMCP) session: shown with an agent badge (change agents-first-class). Absent: a human. */
  kind?: 'agent'
  /** This client knows `note.unpublish` (change note-edit-and-unpublish); absent on older clients, which would keep the idea on their board. */
  unpublish?: true
}

/** An agent invitation as the facilitators see it (change agent-feedback-and-timeboxed-sessions). */
export interface AgentSession {
  key: string
  name: string
  scopes: readonly string[]
  maxIdeas: number
  used: number
  /** Epoch ms the session ends. */
  exp: number
  revoked?: true
}

export interface Snapshot {
  t: 'snapshot'
  /** Server clock, to compensate client clock skew for the timer. */
  now: number
  settings: BoardSettings
  columns: Column[]
  notes: SnapshotNote[]
  groups: SnapshotGroup[]
  actions: ActionItem[]
  timer: TimerState
  agenda: AgendaState | null
  /** Speaking turns and time spoken per participant. */
  talk: TalkState
  /** A "reveal all" countdown in progress or just over (server clock), or null. */
  reveal?: { endsAt: number } | null
  /** ROTI distribution and my own score (counts only, never who). */
  roti?: { counts: number[]; total: number; average: number | null; mine: number | null }
  /** Board chat, oldest first (change board-chat). */
  chat?: SnapshotChatMessage[]
  /** Column open for writing right now, null when every column is (change ux-irritants-wave-3). */
  turn?: string | null
  /** Who is presenting right now: name (null if anonymous), whether it is me, since when. */
  presenting?: { name: string | null; mine: boolean; at: number } | null
  peers: Peer[]
  votesLeft: number
  /** Encrypted boards, facilitators only: the agent invitations. Absent when there is none. */
  agents?: AgentSession[]
  /** The signature profile the genesis declared, as raised since: 2 hybrid facilitator, 3 hybrid facilitator and participants. Absent: none declared (change post-quantum-encryption). */
  floor?: 2 | 3
  /** Encrypted boards: my role and whether I may steer. Absent on legacy boards (everyone steers). */
  access?: {
    role: 'facilitator' | 'co-facilitator' | 'participant'
    canSteer: boolean
    bypassesPhase: boolean
    canManageRoles: boolean
    /** This tab is the lead facilitator (one-facilitator boards). */ isLead: boolean
    /** The facilitator removed this session: it leaves the board. */ removed?: boolean
  }
}

export interface ServerError {
  t: 'error'
  error: ErrorCode
}
export type ServerMessage = Snapshot | ServerError

export interface TalkTurn {
  speaker: string
  /** Display name if the speaker shows it, else null (shown as "Anonymous"). */
  label: string | null
  startedAt: number
  budgetMs: number
}

/** Talk time (change talk-time): the active turn and the time spoken per speaker. */
export interface TalkState {
  active: TalkTurn | null
  /** Total time spoken per speaker, finished turns only. */
  totals: Record<string, { label: string | null; ms: number }>
  /** Raised hands, oldest first. The label is null for a participant who does not show their name. */
  queue: { speaker: string; label: string | null; at: number }[]
}
