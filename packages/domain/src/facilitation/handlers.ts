import {
  agendaRunning,
  closePhase,
  extendPhase,
  MIN,
  newAgenda,
  normalizePolicy,
  phaseClock,
  withEstimatePhase,
  withoutOverride,
} from './agenda'
import { DEFAULT_COLUMN_ICON } from '../shared/icons'
import { getTemplate, localizeTemplate } from '../catalogue/templates'
import { isSealKey } from '../access/keyring'
import { LIMITS, NOTE_TEXT_MIN } from '../shared/limits'
import { type BoardSettings, type BoardState, DISPLAY_SCALES, type ErrorCode } from '../shared/types'
import { clean, done, fail, type HandlerMap, noteCount } from '../shared/outcome'
import { columnsFromTemplate, mapColumns } from './board'
import { emptyTalk } from './talk'

type FacilitationCommand =
  | 'drafts.reveal'
  | 'board.init'
  | 'template.apply'
  | 'settings.update'
  | 'timer.start'
  | 'timer.pause'
  | 'timer.reset'
  | 'board.reset'
  | 'board.destroy'
  | 'column.reset'
  | 'vote.reset'
  | 'agenda.set'
  | 'agenda.options'
  | 'agenda.clear'
  | 'agenda.start'
  | 'agenda.pause'
  | 'agenda.next'
  | 'agenda.advance'
  | 'agenda.prev'
  | 'agenda.extend'
  | 'agenda.end'
  | 'agenda.restart'
  | 'agenda.voteOpen'
  | 'agenda.policy'
  | 'agenda.toClose'

/** The end of the agenda closes voting (results shown): nobody keeps voting on a retro that is over (change feedback-wave-5). */
const closeVoting = (s: BoardState): Pick<BoardState, 'settings'> => ({
  settings: { ...s.settings, votingClosed: true },
})

const withoutReveal = ({ sealedRevealed: _revealed, ...settings }: BoardSettings): BoardSettings => settings

/** A new sealed-ballot round: the ballots and their reveal are gone, the mode and the key stay. */
const freshRound = ({ sealed: _ballots, ...s }: BoardState): BoardState => ({
  ...s,
  settings: withoutReveal(s.settings),
})

const withoutDowns = <T extends { downVoters?: string[] }>({ downVoters: _downs, ...rest }: T): Omit<T, 'downVoters'> =>
  rest

const hasVotes = (s: BoardState): boolean =>
  !!s.sealed?.length ||
  Object.values(s.notes).some((n) => n.voters.length > 0 || !!n.downVoters?.length) ||
  Object.values(s.groups).some((g) => g.voters.length > 0 || !!g.downVoters?.length)

/** Vote style switch (change up-down-votes): fixed once a vote exists, `vote.reset` starts again. Dots is stored as absence. */
function withVoteStyle(
  s: BoardState,
  style: BoardSettings['voteStyle'],
  settings: BoardSettings,
): BoardSettings | ErrorCode {
  if (style === undefined) return settings
  if (style === (s.settings.voteStyle ?? 'dots')) return settings
  if (hasVotes(s)) return 'not-empty'
  const { voteStyle: _old, ...rest } = settings
  return style === 'updown' ? { ...rest, voteStyle: 'updown' } : rest
}

/**
 * Sealed ballot switch and ballot key (change voting-v2-and-ranking). They change only while no vote exists, so a round
 * never mixes two modes or two keys; `vote.reset` starts a new round. The mode needs a well-formed public key.
 */
function withSealedBallot(
  s: BoardState,
  c: { sealedBallot?: boolean; ballotKey?: string },
  settings: BoardSettings,
): BoardSettings | ErrorCode {
  const on = c.sealedBallot ?? !!s.settings.sealedBallot
  const key = on ? (c.ballotKey ?? s.settings.ballotKey) : undefined
  if (on && !(key && isSealKey(key))) return 'invalid'
  // The key is kept only while the mode is on, so the same key is the same mode: nothing changes.
  if (key === s.settings.ballotKey) return settings
  if (hasVotes(s)) return 'not-empty'
  const { sealedBallot: _mode, ballotKey: _key, sealedRevealed: _revealed, ...rest } = settings
  return on ? { ...rest, sealedBallot: true, ballotKey: key! } : rest
}

/** Facilitation context: board setup, settings and the shared timer. */
export const facilitationHandlers: HandlerMap<FacilitationCommand> = {
  'board.init': (s, c, _a, ctx) => {
    if (s.settings.initialized) return fail('not-empty')
    const tpl = getTemplate(c.templateId)
    if (!tpl) return fail('not-found')
    return done(
      {
        ...s,
        columns: c.columns?.length
          ? c.columns.map((x) => ({
              id: ctx.newId(),
              title: x.title,
              subtitle: x.subtitle ?? '',
              icon: x.icon ?? DEFAULT_COLUMN_ICON,
              ...(x.color === undefined ? {} : { color: x.color }),
              ...(x.votable === false ? { votable: false } : {}),
            }))
          : columnsFromTemplate(localizeTemplate(tpl, c.locale), ctx.newId, c.votable),
        settings: {
          ...s.settings,
          initialized: true,
          templateId: tpl.id,
          themeId: c.themeId,
          title: c.title ?? s.settings.title,
          ...(c.locale ? { locale: c.locale } : {}),
          ...(c.openFacilitation !== undefined ? { openFacilitation: c.openFacilitation } : {}),
          ...(c.announceArrivals !== undefined ? { announceArrivals: c.announceArrivals } : {}),
          ...(c.announcePublish !== undefined ? { announcePublish: c.announcePublish } : {}),
          ...(c.voteStyle === 'updown' ? { voteStyle: 'updown' as const } : {}),
        },
      },
      { meta: true, wipe: true },
    )
  },

  'template.apply': (s, c, _a, ctx) => {
    const tpl = getTemplate(c.templateId)
    if (!tpl) return fail('not-found')
    const mode = c.mode ?? (c.wipe ? 'wipe' : null)
    if (noteCount(s) > 0 && !mode) return fail('not-empty')
    if (mode === 'migrate' && noteCount(s) > 0) {
      // New columns reuse the ids of the old ones by position (drafts and links stay valid); extra old columns collapse into the last.
      const fresh = columnsFromTemplate(localizeTemplate(tpl, c.locale), ctx.newId).map((col, i) => ({
        ...col,
        id: s.columns[i]?.id ?? col.id,
      }))
      const map = mapColumns(
        s.columns.map((x) => x.id),
        fresh.map((x) => x.id),
      )
      const notes = { ...s.notes }
      const groups = { ...s.groups }
      const dirty = clean()
      for (const n of Object.values(s.notes)) {
        const to = map[n.columnId] ?? fresh[fresh.length - 1]!.id
        if (to === n.columnId) continue
        notes[n.id] = { ...n, columnId: to }
        dirty.notes.push(n.id)
      }
      for (const g of Object.values(s.groups)) {
        const to = map[g.columnId] ?? fresh[fresh.length - 1]!.id
        if (to === g.columnId) continue
        groups[g.id] = { ...g, columnId: to }
        dirty.groups.push(g.id)
      }
      return done(
        { ...s, columns: fresh, notes, groups, settings: { ...s.settings, templateId: tpl.id } },
        { ...dirty, meta: true },
      )
    }
    return done(
      freshRound({
        ...s,
        columns: columnsFromTemplate(localizeTemplate(tpl, c.locale), ctx.newId),
        notes: {},
        groups: {},
        settings: { ...s.settings, templateId: tpl.id },
      }),
      { meta: true, wipe: true },
    )
  },

  'settings.update': (s, c) => {
    if (
      c.noteMaxLength !== undefined &&
      !(Number.isInteger(c.noteMaxLength) && c.noteMaxLength >= NOTE_TEXT_MIN && c.noteMaxLength <= LIMITS.noteText)
    )
      return fail('invalid')
    const settings = {
      ...s.settings,
      title: c.title ?? s.settings.title,
      voteLimit: c.voteLimit ?? s.settings.voteLimit,
      // Per-item cap never above the per-person budget.
      maxVotesPerItem: Math.min(c.maxVotesPerItem ?? s.settings.maxVotesPerItem, c.voteLimit ?? s.settings.voteLimit),
      votable: c.votable ?? s.settings.votable,
      secretVoting: c.secretVoting ?? s.settings.secretVoting,
      ...(c.votingEnabled !== undefined ? { votingEnabled: c.votingEnabled } : {}),
      locked: c.locked ?? s.settings.locked,
      ...(c.agentVotes !== undefined ? { agentVotes: c.agentVotes } : {}),
      browserAgentsAllowed: c.browserAgentsAllowed ?? s.settings.browserAgentsAllowed,
      openFacilitation: c.openFacilitation ?? s.settings.openFacilitation,
      actionMode: c.actionMode ?? s.settings.actionMode,
      themeId: c.themeId ?? s.settings.themeId,
      talkMode: c.talkMode ?? s.settings.talkMode,
      talkBudgetMs: c.talkBudgetSec !== undefined ? c.talkBudgetSec * 1000 : s.settings.talkBudgetMs,
      talkSelfStart: c.talkSelfStart ?? s.settings.talkSelfStart,
      noteMaxLength: c.noteMaxLength ?? s.settings.noteMaxLength,
      ...(c.announceArrivals !== undefined ? { announceArrivals: c.announceArrivals } : {}),
      ...(c.announcePublish !== undefined ? { announcePublish: c.announcePublish } : {}),
      ...(c.hideWritingOnReturn !== undefined ? { hideWritingOnReturn: c.hideWritingOnReturn } : {}),
      ...(c.progressBar !== undefined ? { progressBar: c.progressBar } : {}),
      // Stryker disable next-line ConditionalExpression: includes(undefined) is already false, the guard only narrows the type
      ...(c.noteSize !== undefined && DISPLAY_SCALES.includes(c.noteSize) ? { noteSize: c.noteSize } : {}),
      // Stryker disable next-line ConditionalExpression: includes(undefined) is already false, the guard only narrows the type
      ...(c.noteText !== undefined && DISPLAY_SCALES.includes(c.noteText) ? { noteText: c.noteText } : {}),
    }
    const styled = withVoteStyle(s, c.voteStyle, settings)
    // Stryker disable next-line ConditionalExpression,StringLiteral: a style error is 'not-empty' (a vote exists), and withSealedBallot answers the same on that board
    const next = typeof styled === 'string' ? styled : withSealedBallot(s, c, styled)
    if (typeof next === 'string') return fail(next)
    // The two modes exclude each other: a sealed ballot counts dots only.
    if (next.sealedBallot && next.voteStyle === 'updown') return fail('invalid')
    return done({ ...s, settings: next }, { meta: true })
  },

  /** Countdown for everyone: at `endsAt` each client publishes its own drafts (clients decide, drafts are local). */
  'drafts.reveal': (s, c, _a, ctx) => {
    const seconds = Math.min(30, Math.max(3, Math.trunc(c.seconds ?? 5)))
    return done({ ...s, reveal: { endsAt: ctx.now + seconds * 1000 } }, { meta: true })
  },

  'timer.start': (s, _c, _a, ctx) => {
    if (s.timer.running) return done(s, {})
    const remaining = s.timer.remaining > 0 ? s.timer.remaining : s.timer.length
    return done({ ...s, timer: { ...s.timer, running: true, remaining, endsAt: ctx.now + remaining } }, { meta: true })
  },

  'timer.pause': (s, _c, _a, ctx) => {
    if (!s.timer.running) return done(s, {})
    const remaining = Math.max(0, s.timer.endsAt - ctx.now)
    return done({ ...s, timer: { ...s.timer, running: false, remaining, endsAt: 0 } }, { meta: true })
  },

  'timer.reset': (s, c, _a, ctx) => {
    const length = c.minutes ? c.minutes * 60_000 : s.timer.length
    // Optionally restart the clock of the running phase too (a paused phase stays paused, at zero).
    const agenda =
      c.agendaClock && agendaRunning(s.agenda)
        ? { ...s.agenda, startedAt: ctx.now, pausedAt: s.agenda.pausedAt === null ? null : ctx.now }
        : s.agenda
    return done({ ...s, agenda, timer: { running: false, endsAt: 0, remaining: length, length } }, { meta: true })
  },

  'board.reset': (s) =>
    done(
      freshRound({
        ...s,
        notes: {},
        groups: {},
        actions: {},
        timer: { running: false, endsAt: 0, remaining: s.timer.length, length: s.timer.length },
        // A reset board starts its agenda over.
        agenda: s.agenda ? { ...s.agenda, current: -1, startedAt: 0, pausedAt: null } : null,
        talk: emptyTalk(),
        reveal: null,
        roti: {},
      }),
      { meta: true, wipe: true },
    ),

  /** Empties one column: its notes and clusters. Other columns, votes and actions elsewhere stay. */
  'column.reset': (s, c) => {
    if (!s.columns.some((x) => x.id === c.id)) return fail('not-found')
    const notes = Object.fromEntries(Object.entries(s.notes).filter(([, n]) => n.columnId !== c.id))
    const groups = Object.fromEntries(Object.entries(s.groups).filter(([, g]) => g.columnId !== c.id))
    return done({ ...s, notes, groups }, { meta: true, wipe: true })
  },

  /** Clears every vote (notes and clusters) and reopens voting. */
  'vote.reset': (s) =>
    done(
      freshRound({
        ...s,
        notes: Object.fromEntries(Object.entries(s.notes).map(([id, n]) => [id, { ...withoutDowns(n), voters: [] }])),
        groups: Object.fromEntries(Object.entries(s.groups).map(([id, g]) => [id, { ...withoutDowns(g), voters: [] }])),
        settings: { ...s.settings, votingClosed: false },
      }),
      { meta: true, wipe: true },
    ),

  /** Closes the board for good: content wiped, clock stopped, and the ledger ignores everything after it. */
  'board.destroy': (s) =>
    done(
      freshRound({
        ...s,
        notes: {},
        groups: {},
        actions: {},
        timer: { running: false, endsAt: 0, remaining: s.timer.length, length: s.timer.length },
        agenda: null,
        talk: emptyTalk(),
        settings: { ...s.settings, locked: true, destroyed: true },
      }),
      { meta: true, wipe: true },
    ),

  // Agenda (time boxes). Phases can be replaced only before the start or after the end.
  'agenda.set': (s, c, _a, ctx) => {
    if (agendaRunning(s.agenda)) {
      const agenda = withEstimatePhase(s.agenda, c.phases, ctx.newId)
      return agenda ? done({ ...s, agenda }, { meta: true }) : fail('invalid')
    }
    return done(
      { ...s, agenda: newAgenda(c.phases, ctx.newId, { rules: c.rules, autoPublish: c.autoPublish, chain: c.chain }) },
      { meta: true },
    )
  },
  'agenda.options': (s, c) => {
    if (!s.agenda) return fail('not-found')
    return done(
      {
        ...s,
        agenda: {
          ...s.agenda,
          rules: c.rules ?? s.agenda.rules,
          autoPublish: c.autoPublish ?? s.agenda.autoPublish,
          chain: c.chain ?? s.agenda.chain,
        },
      },
      { meta: true },
    )
  },
  'agenda.clear': (s) => done({ ...s, agenda: null }, { meta: true }),
  'agenda.start': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!a || a.current >= a.phases.length) return fail('invalid')
    if (a.current < 0)
      return done({ ...s, agenda: { ...a, current: 0, startedAt: ctx.now, pausedAt: null } }, { meta: true })
    if (a.pausedAt === null) return done(s, {})
    // Resume: the pause does not count as elapsed time.
    return done(
      { ...s, agenda: { ...a, startedAt: a.startedAt + (ctx.now - a.pausedAt), pausedAt: null } },
      { meta: true },
    )
  },
  'agenda.pause': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!agendaRunning(a)) return fail('invalid')
    if (a.pausedAt !== null) return done(s, {})
    return done({ ...s, agenda: { ...a, pausedAt: ctx.now } }, { meta: true })
  },
  'agenda.next': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!a || a.current >= a.phases.length) return fail('invalid')
    const finished = a.current + 1 >= a.phases.length
    return done(
      {
        ...s,
        ...(finished ? closeVoting(s) : {}),
        agenda: {
          ...withoutOverride(a),
          phases: closePhase(a, ctx.now),
          current: a.current + 1,
          startedAt: ctx.now,
          pausedAt: null,
        },
      },
      { meta: true },
    )
  },
  /**
   * Automatic hand-over (change feedback-wave-6): sent by a facilitator client when the planned time is over.
   * Idempotent: it only counts for the phase it names, once the time is really up, never from the last phase.
   */
  'agenda.advance': (s, c, _a, ctx) => {
    const a = s.agenda
    if (
      !agendaRunning(a) ||
      !a.chain ||
      a.pausedAt !== null ||
      a.current !== c.from ||
      a.current + 1 >= a.phases.length
    )
      return done(s, {})
    if (phaseClock(a, ctx.now).remainingMs > 1500) return done(s, {})
    return done(
      {
        ...s,
        agenda: {
          ...withoutOverride(a),
          phases: closePhase(a, ctx.now),
          current: a.current + 1,
          startedAt: ctx.now,
          pausedAt: null,
        },
      },
      { meta: true },
    )
  },
  /** Back to the previous phase, which resumes with the time it had left. */
  'agenda.prev': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!a || a.current <= 0) return fail('invalid')
    const index = Math.min(a.current, a.phases.length) - 1
    const target = a.phases[index]!
    // The phase left behind loses its recorded time; the one we return to continues from what it had spent.
    const phases = a.phases.map((p, i) => {
      if (i !== index && i !== a.current) return p
      const { actualMs: _drop, ...rest } = p
      return rest
    })
    return done(
      {
        ...s,
        agenda: {
          ...withoutOverride(a),
          phases,
          current: index,
          startedAt: ctx.now - Math.min(target.actualMs ?? 0, target.plannedMs),
          pausedAt: null,
        },
      },
      { meta: true },
    )
  },
  'agenda.extend': (s, c) => {
    if (!agendaRunning(s.agenda)) return fail('invalid')
    return done({ ...s, agenda: extendPhase(s.agenda, c.minutes * MIN, c.borrow) }, { meta: true })
  },
  'agenda.end': (s, _c, _a, ctx) => {
    if (!s.agenda) return fail('not-found')
    return done(
      {
        ...s,
        ...closeVoting(s),
        agenda: {
          ...withoutOverride(s.agenda),
          phases: closePhase(s.agenda, ctx.now),
          current: s.agenda.phases.length,
          pausedAt: null,
        },
      },
      { meta: true },
    )
  },

  /** Restart every chronometer: the agenda goes back to its first phase with no time spent, the board timer is reset, voting reopens. */
  'agenda.restart': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!a) return fail('not-found')
    const phases = a.phases.map(({ actualMs: _drop, ...rest }) => rest)
    const timer = { running: false, endsAt: 0, remaining: s.timer.length, length: s.timer.length }
    return done(
      {
        ...s,
        timer,
        settings: { ...s.settings, votingClosed: false },
        agenda: { ...withoutOverride(a), phases, current: 0, startedAt: ctx.now, pausedAt: null },
      },
      { meta: true },
    )
  },

  /** Open (or end) voting outside the Vote phase. Explicit, and cleared at the next phase change. */
  'agenda.voteOpen': (s, c) => {
    const a = s.agenda
    if (!agendaRunning(a)) return fail('invalid')
    if (!!a.voteOpen === c.on) return done(s, {})
    return done({ ...s, agenda: c.on ? { ...a, voteOpen: true } : withoutOverride(a) }, { meta: true })
  },

  /**
   * Per-phase capability policy (change phase-controls). The given capabilities are merged into the stored ones; a value equal to the
   * preset is dropped, and a policy left empty is removed, so `reset` ("Reset to recommended") clears the stored ones first.
   */
  'agenda.policy': (s, c) => {
    const a = s.agenda
    if (!a) return fail('not-found')
    const i = a.phases.findIndex((p) => p.id === c.phase)
    if (i < 0) return fail('not-found')
    const phase = a.phases[i]!
    const merged = normalizePolicy(phase.kind, { ...(c.reset ? {} : phase.policy), ...c.policy })
    if (JSON.stringify(merged ?? null) === JSON.stringify(phase.policy ?? null)) return done(s, {})
    const { policy: _old, ...rest } = phase
    const phases = a.phases.map((p, j) => (j === i ? (merged ? { ...rest, policy: merged } : rest) : p))
    return done({ ...s, agenda: { ...a, phases } }, { meta: true })
  },

  /** Jump to the close phase from any earlier phase; skipped phases keep no actual time. */
  'agenda.toClose': (s, _c, _a, ctx) => {
    const a = s.agenda
    if (!agendaRunning(a)) return fail('invalid')
    const index = a.phases.findIndex((p) => p.kind === 'close')
    if (index < 0) return fail('not-found')
    if (index <= a.current) return done(s, {})
    return done(
      {
        ...s,
        agenda: {
          ...withoutOverride(a),
          phases: closePhase(a, ctx.now),
          current: index,
          startedAt: ctx.now,
          pausedAt: null,
        },
      },
      { meta: true },
    )
  },
}
