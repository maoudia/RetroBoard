/**
 * Time-boxed agenda (change timeboxed-agenda): ordered phases with planned durations, a running
 * phase clock, and time borrowing. Pure: every replica computes the same times from event clocks.
 */
import type { CommandType } from '../shared/commands'

/** The phases of the four agenda presets, in order. */
export const PRESET_KINDS = ['checkin', 'review', 'write', 'group', 'vote', 'rank', 'actions', 'close'] as const
/** `estimate` (change board-estimation-phase) is added by the facilitator: no preset holds it. */
export const PHASE_KINDS = [...PRESET_KINDS, 'estimate'] as const
export type PhaseKind = (typeof PHASE_KINDS)[number]
export type PresetKind = (typeof PRESET_KINDS)[number]

export interface Phase {
  id: string
  kind: PhaseKind
  plannedMs: number
  /** Time actually spent, pauses excluded; set when the phase is left (for the retro report). */
  actualMs?: number
  /** Capabilities that differ from the preset of the kind (change phase-controls); absent means the preset. */
  policy?: PhasePolicy
}

/**
 * Time the running phase may still use: what the whole retro was planned for minus what the phases left behind
 * took. The chronometer stops there instead of running forever (change ux-irritants-wave-3).
 */
export function phaseBudgetMs(a: AgendaState): number {
  const total = a.phases.reduce((n, p) => n + p.plannedMs, 0)
  const spent = a.phases.reduce((n, p, i) => n + (i === a.current ? 0 : (p.actualMs ?? 0)), 0)
  return Math.max(0, total - spent)
}

/** The running phase with its actual time recorded (left by next or end). */
export function closePhase(a: AgendaState, now: number): Phase[] {
  if (a.current < 0 || a.current >= a.phases.length) return a.phases
  const spent = Math.min(Math.max(0, (a.pausedAt ?? now) - a.startedAt), phaseBudgetMs(a))
  return a.phases.map((p, i) => (i === a.current ? { ...p, actualMs: spent } : p))
}

export interface AgendaState {
  phases: Phase[]
  /** -1 before the start, an index while running, phases.length once ended. */
  current: number
  /** When the current phase started, shifted forward by pauses. */
  startedAt: number
  /** Set while paused. */
  pausedAt: number | null
  /** Phase rules: participants may only do what the current phase is about. */
  rules: boolean
  /** Publish everyone's drafts when the Write phase ends. */
  autoPublish: boolean
  /** Hand over to the next phase when the planned time is over (change feedback-wave-6). */
  chain?: boolean
  /** Facilitator override: voting is open outside the Vote phase. Cleared at the next phase change. */
  voteOpen?: boolean
}

/** The agenda without the voting override (every phase change drops it). */
export function withoutOverride(a: AgendaState): AgendaState {
  const { voteOpen: _gone, ...rest } = a
  return rest
}

export const MIN = 60_000
/** A phase never shrinks below this when time is borrowed from it. */
export const PHASE_FLOOR_MS = 60_000

/** Minutes per phase for each preset total (sums are exact). */
export const AGENDA_PRESETS: Record<30 | 45 | 60 | 90, Record<PresetKind, number>> = {
  30: { checkin: 2, review: 3, write: 6, group: 4, vote: 3, rank: 2, actions: 7, close: 3 },
  45: { checkin: 3, review: 4, write: 8, group: 6, vote: 4, rank: 3, actions: 12, close: 5 },
  60: { checkin: 5, review: 5, write: 10, group: 8, vote: 5, rank: 5, actions: 15, close: 7 },
  90: { checkin: 7, review: 8, write: 15, group: 12, vote: 8, rank: 7, actions: 23, close: 10 },
}

export interface PhaseInput {
  kind: PhaseKind
  minutes: number
  policy?: PhasePolicy
}

export const presetPhases = (total: keyof typeof AGENDA_PRESETS): PhaseInput[] =>
  PRESET_KINDS.map((kind) => ({ kind, minutes: AGENDA_PRESETS[total][kind] }))

export function newAgenda(
  phases: readonly PhaseInput[],
  newId: () => string,
  opts: { rules?: boolean; autoPublish?: boolean; chain?: boolean } = {},
): AgendaState {
  return {
    phases: phases.map((p) => {
      const policy = p.policy && normalizePolicy(p.kind, p.policy)
      return { id: newId(), kind: p.kind, plannedMs: Math.round(p.minutes * MIN), ...(policy ? { policy } : {}) }
    }),
    current: -1,
    startedAt: 0,
    pausedAt: null,
    rules: opts.rules ?? true,
    autoPublish: opts.autoPublish ?? true,
    chain: opts.chain ?? false,
  }
}

/**
 * A running agenda may be given one estimate phase right after the current one (change board-estimation-phase, task 2.3): the new list must be the
 * running one with that phase inserted and nothing else changed. Returns the agenda with the phase in, or null for any other list.
 */
export function withEstimatePhase(
  a: AgendaState,
  phases: readonly PhaseInput[],
  newId: () => string,
): AgendaState | null {
  const at = a.current + 1
  // With one phase more than the agenda, the index `at` (at most its length) is in the list.
  const added = phases[at]!
  if (phases.length !== a.phases.length + 1 || added.kind !== 'estimate' || a.phases.some((p) => p.kind === 'estimate'))
    return null
  const same = a.phases.every((p, i) => {
    const q = phases[i < at ? i : i + 1]!
    return q.kind === p.kind && Math.round(q.minutes * MIN) === p.plannedMs
  })
  if (!same) return null
  const [phase] = newAgenda([added], newId).phases
  return { ...a, phases: [...a.phases.slice(0, at), phase!, ...a.phases.slice(at)] }
}

export const agendaRunning = (a: AgendaState | null): a is AgendaState =>
  !!a && a.current >= 0 && a.current < a.phases.length

export interface PhaseClock {
  index: number
  phase: Phase | null
  elapsedMs: number
  /** Negative in overtime. */
  remainingMs: number
  overtime: boolean
  paused: boolean
  /** The whole retro time is used up: the clock is frozen. */
  capped: boolean
  totalPlannedMs: number
  /** Time really spent: the recorded time of the phases left behind plus the running one (a skipped phase adds what it really took, never its plan). */
  totalElapsedMs: number
}

export function phaseClock(a: AgendaState, now: number): PhaseClock {
  const totalPlannedMs = a.phases.reduce((n, p) => n + p.plannedMs, 0)
  const spent = a.phases.reduce((n, p) => n + (p.actualMs ?? 0), 0)
  const running = a.current >= 0 && a.current < a.phases.length
  if (!running) {
    const ended = a.current >= a.phases.length
    return {
      index: a.current,
      phase: null,
      elapsedMs: 0,
      remainingMs: 0,
      overtime: false,
      paused: false,
      capped: false,
      totalPlannedMs,
      totalElapsedMs: ended ? spent : 0,
    }
  }
  const phase = a.phases[a.current]!
  const raw = Math.max(0, (a.pausedAt ?? now) - a.startedAt)
  const budget = phaseBudgetMs(a)
  const elapsedMs = Math.min(raw, budget)
  const remainingMs = phase.plannedMs - elapsedMs
  return {
    index: a.current,
    phase,
    elapsedMs,
    remainingMs,
    overtime: remainingMs < 0,
    paused: a.pausedAt !== null,
    capped: raw >= budget,
    totalPlannedMs,
    totalElapsedMs: spent + elapsedMs,
  }
}

/**
 * Extends the current phase by `deltaMs`. With `borrow`, the time is taken from later phases in
 * proportion to what each can give above the floor (whole seconds, deterministic); whatever
 * they cannot give extends the total.
 */
export function extendPhase(a: AgendaState, deltaMs: number, borrow: boolean): AgendaState {
  if (a.current < 0 || a.current >= a.phases.length) return a
  const phases = a.phases.map((p) => ({ ...p }))
  phases[a.current]!.plannedMs += deltaMs
  if (borrow) {
    const later = phases.slice(a.current + 1)
    const room = later.map((p) => Math.max(0, p.plannedMs - PHASE_FLOOR_MS))
    const available = room.reduce((n, r) => n + r, 0)
    const take = Math.min(deltaMs, available)
    if (take > 0) {
      const shares = room.map((r) => Math.floor((take * r) / available / 1000) * 1000)
      let rest = take - shares.reduce((n, s) => n + s, 0)
      // Rounding leftovers go to the phases with the most room; the sort is stable, so a tie keeps the phase order.
      for (const i of room
        .map((r, i) => [r, i] as const)
        .sort((x, y) => y[0] - x[0])
        .map(([, i]) => i)) {
        const extra = Math.min(rest, room[i]! - shares[i]!)
        shares[i]! += extra
        rest -= extra
      }
      later.forEach((p, i) => {
        p.plannedMs -= shares[i]!
      })
    }
  }
  return { ...a, phases }
}

/** What each phase is about: participants may do these, facilitators may do anything (the recommended preset). */
export const PHASE_PRESETS: Record<PhaseKind, readonly CommandType[]> = {
  // Stryker disable next-line ArrayDeclaration: an array holding something that is no command allows nothing, like the empty one
  checkin: [],
  review: ['action.status', 'action.update', 'action.toggle'],
  write: ['note.add', 'note.addMany', 'note.edit', 'note.delete', 'note.unpublish', 'note.color'],
  // note.addMany: drafts auto-published when Write ends land at the start of Group.
  group: [
    'note.group',
    'note.ungroup',
    'note.move',
    'group.rename',
    'group.recolor',
    'group.dissolve',
    'group.merge',
    'group.move',
    'note.edit',
    'note.color',
    'note.addMany',
  ],
  vote: ['vote.add', 'vote.remove', 'vote.toggle', 'vote.up', 'vote.down', 'vote.clear', 'vote.seal', 'vote.unseal'],
  rank: ['action.add'],
  actions: ['action.add', 'action.update', 'action.status', 'action.toggle', 'action.delete'],
  close: ['roti.set'],
  // Nobody writes, groups or moves notes while the tickets are estimated; the estimation has its own commands (the estimation body).
  estimate: [],
}

export const CAPABILITIES = ['write', 'publish', 'group', 'vote', 'actions', 'freeze'] as const
export type Capability = (typeof CAPABILITIES)[number]
/** Only the capabilities that differ from the preset are stored: a reset deletes the key. */
export type PhasePolicy = Partial<Record<Capability, boolean>>

/** The commands each capability governs; `freeze` governs all of them for participants. */
export const CAPABILITY_COMMANDS: Record<Exclude<Capability, 'freeze'>, readonly CommandType[]> = {
  write: ['note.add', 'note.edit', 'note.delete', 'note.unpublish', 'note.color'],
  publish: ['note.addMany'],
  group: [
    'note.group',
    'note.ungroup',
    'note.move',
    'group.rename',
    'group.recolor',
    'group.dissolve',
    'group.merge',
    'group.move',
  ],
  vote: ['vote.add', 'vote.remove', 'vote.toggle', 'vote.up', 'vote.down', 'vote.clear', 'vote.seal', 'vote.unseal'],
  actions: ['action.add', 'action.update', 'action.status', 'action.toggle', 'action.delete'],
}

/** Is the capability fully on in the preset of this kind (all of its commands are allowed)? A partial one reads as off. */
export const presetCapability = (kind: PhaseKind, capability: Capability): boolean =>
  capability !== 'freeze' && CAPABILITY_COMMANDS[capability].every((c) => PHASE_PRESETS[kind].includes(c))

/** A value that changes nothing against the preset: on while all its commands are allowed, off while none is, never freeze on. */
const redundant = (kind: PhaseKind, capability: Capability, on: boolean): boolean => {
  if (capability === 'freeze') return !on
  const inPreset = CAPABILITY_COMMANDS[capability].filter((c) => PHASE_PRESETS[kind].includes(c)).length
  return on ? inPreset === CAPABILITY_COMMANDS[capability].length : inPreset === 0
}

/** Is the capability on for participants in this phase: the stored value, else the preset (freeze is off unless stored). */
export const capabilityOn = (phase: Pick<Phase, 'kind' | 'policy'>, capability: Capability): boolean =>
  phase.policy?.[capability] ?? presetCapability(phase.kind, capability)

/** The policy without the values that equal the preset, or undefined when nothing differs. */
export function normalizePolicy(kind: PhaseKind, policy: PhasePolicy): PhasePolicy | undefined {
  const out: PhasePolicy = {}
  for (const c of CAPABILITIES) if (policy[c] !== undefined && !redundant(kind, c, policy[c]!)) out[c] = policy[c]
  return Object.keys(out).length ? out : undefined
}

/** Does the phase (kind and policy) allow a participant to run the command? A bare kind means its preset. */
export function phaseAllows(phase: PhaseKind | Pick<Phase, 'kind' | 'policy'>, command: CommandType): boolean {
  const { kind, policy } = typeof phase === 'string' ? { kind: phase, policy: undefined } : phase
  if (!policy) return PHASE_PRESETS[kind].includes(command)
  if (policy.freeze) return false
  let allowed = PHASE_PRESETS[kind].includes(command)
  for (const c of Object.keys(CAPABILITY_COMMANDS) as (keyof typeof CAPABILITY_COMMANDS)[]) {
    if (policy[c] !== undefined && CAPABILITY_COMMANDS[c].includes(command)) allowed = policy[c]!
  }
  return allowed
}

/** Phase rules: is this command allowed for a participant right now? Always true without running rules. */
export function allowedInPhase(a: AgendaState | null, command: CommandType): boolean {
  if (!agendaRunning(a) || !a.rules) return true
  // Taking and giving back one's own speaking turn is never a phase matter.
  if (
    command === 'talk.self' ||
    command === 'talk.done' ||
    command === 'talk.raise' ||
    command === 'talk.lower' ||
    command === 'chat.post' ||
    command === 'chat.edit' ||
    command === 'chat.delete' ||
    command === 'presenter.set'
  )
    return true
  if (a.voteOpen && phaseAllows('vote', command)) return true
  return phaseAllows(a.phases[a.current]!, command)
}
