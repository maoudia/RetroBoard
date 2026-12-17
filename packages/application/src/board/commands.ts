import {
  CHAT_TEXT_MAX,
  type ActionStatusName,
  type Command,
  type PhaseKindName,
  type ErrorCode,
  type ImportedAction,
  LIMITS,
  type NewNote,
  type PhasePolicy,
  type Snapshot,
  type TimerMinutes,
  type VotableKind,
  type VoteStyle,
} from '@retroboard/domain'
import { err, ok, type Result } from '../result'
import type { BoardChannel } from '../ports'
import { createUndoStack, type Inverse, inverseOf, type UndoLabel } from './history'
import type { HistoryEntry } from './history-log'

/** Errors a board use case can return before or instead of reaching the room. */
export type BoardError = ErrorCode | 'offline'
export type BoardResult = Result<BoardError>

export interface BoardCommandDeps {
  /** Current channel, null when not connected. */
  channel(): BoardChannel | null
  /** Latest snapshot seen by this participant, null before the first one. */
  view(): Snapshot | null
  /** Called with the number of actions that can be undone, after each change of the history. */
  onHistory?(size: number, redoSize: number): void
}

export interface SettingsPatch {
  title?: string
  voteLimit?: number
  maxVotesPerItem?: number
  actionMode?: 'checkbox' | 'workflow'
  votable?: 'notes' | 'clusters' | 'both'
  secretVoting?: boolean
  voteStyle?: VoteStyle
  sealedBallot?: boolean
  ballotKey?: string
  votingEnabled?: boolean
  locked?: boolean
  browserAgentsAllowed?: boolean
  agentVotes?: boolean
  openFacilitation?: boolean
  themeId?: string
  talkMode?: 'off' | 'ring' | 'popup'
  talkBudgetSec?: number
  talkSelfStart?: boolean
  noteMaxLength?: number
  announceArrivals?: boolean
  announcePublish?: boolean
  hideWritingOnReturn?: boolean
  progressBar?: boolean
  noteSize?: 'small' | 'normal' | 'large'
  noteText?: 'small' | 'normal' | 'large'
}
export interface ColumnInput {
  title: string
  subtitle?: string
  icon?: Extract<Command, { t: 'column.add' }>['icon']
  color?: number
  votable?: boolean
}

/**
 * Board use cases shared by the UI, browser agents (WebMCP) and tests.
 * They check what the participant can already know locally, then send the command;
 * the room (or every peer, later) remains the authority.
 */
export function createBoardCommands(deps: BoardCommandDeps) {
  const send = (cmd: Command): BoardResult => (deps.channel()?.send(cmd) ? ok() : err('offline'))
  const locked = () => deps.view()?.settings.locked ?? false
  const privileged = () => {
    const role = deps.view()?.access?.role
    return role === 'facilitator' || role === 'co-facilitator'
  }
  const whenOpen = (cmd: Command): BoardResult => (locked() ? err('locked') : send(cmd))
  // Reversible actions of this participant, undone with compensating commands (change board-undo-rewind).
  const history = createUndoStack()
  const redoStack = createUndoStack()
  const changed = () => deps.onHistory?.(history.size, redoStack.size)
  /** Sends a reversible command and remembers how to take it back; the inverse is computed from the state before it. */
  const tracked = (cmd: Command, guarded: boolean): BoardResult => {
    const inverse = inverseOf(cmd, deps.view())
    const r = guarded ? whenOpen(cmd) : send(cmd)
    if (r.ok && inverse) {
      history.push(inverse)
      redoStack.clear()
      changed()
    }
    return r
  }

  return {
    /** Publishes drafts in batches the protocol accepts; stops at the first failure. */
    publish(items: NewNote[]): BoardResult {
      if (locked()) return err('locked')
      for (let i = 0; i < items.length; i += LIMITS.maxBatch) {
        const sent = send({ t: 'note.addMany', items: items.slice(i, i + LIMITS.maxBatch) })
        if (!sent.ok) return sent
      }
      return ok()
    },
    // A facilitator edits also on a locked board, as the domain allows (change edit-published-notes); everyone else follows the lock.
    editNote: (id: string, text: string) => tracked({ t: 'note.edit', id, text }, !privileged()),
    deleteNote: (id: string) => tracked({ t: 'note.delete', id }, true),
    /** Takes my idea (or, for a facilitator, anyone's) off the board; its author's device recovers it as a draft (change note-edit-and-unpublish). */
    unpublishNote: (id: string) => tracked({ t: 'note.unpublish', id }, true),
    moveNote: (id: string, columnId: string) => tracked({ t: 'note.move', id, columnId }, true),
    recolorNote: (id: string, color: number) => tracked({ t: 'note.color', id, color }, false),
    recolorGroup: (id: string, color: number) => send({ t: 'group.recolor', id, color }),
    groupNotes: (id: string, ontoId: string) => (id === ontoId ? ok() : tracked({ t: 'note.group', id, ontoId }, true)),
    ungroupNote: (id: string) => tracked({ t: 'note.ungroup', id }, true),
    freeze: (id: string) => send({ t: 'note.freeze', id }),
    approve: (id: string) => send({ t: 'note.approve', id }),
    pin: (id: string) => send({ t: 'note.pin', id }),
    unpin: (id: string) => send({ t: 'note.unpin', id }),
    unfreeze: (id: string) => send({ t: 'note.unfreeze', id }),
    renameGroup: (id: string, title: string) => tracked({ t: 'group.rename', id, title }, false),
    dissolveGroup: (id: string) => whenOpen({ t: 'group.dissolve', id }),
    moveGroup: (id: string, columnId: string) => whenOpen({ t: 'group.move', id, columnId }),
    mergeGroups: (id: string, ontoId: string) => (id === ontoId ? ok() : whenOpen({ t: 'group.merge', id, ontoId })),

    /** Takes back my latest reversible action (group, ungroup, move, edit, colour, cluster title). Returns what was undone, or null when nothing can be. */
    undo(): { result: BoardResult; label: UndoLabel } | null {
      const step = history.pop()
      if (!step) return null
      for (const c of step.commands) {
        const r = locked() ? err('locked') : send(c)
        if (!r.ok) {
          changed()
          return { result: r, label: step.label }
        }
      }
      if (step.redo) redoStack.push({ label: step.label, commands: step.redo })
      changed()
      return { result: ok(), label: step.label }
    },
    /** Puts back what I just undid (Ctrl+Shift+Z). The action can be undone again. */
    redo(): { result: BoardResult; label: UndoLabel } | null {
      const step = redoStack.pop()
      if (!step) return null
      for (const c of step.commands) {
        const inverse = inverseOf(c, deps.view())
        const r = locked() ? err('locked') : send(c)
        if (!r.ok) {
          changed()
          return { result: r, label: step.label }
        }
        if (inverse) history.push(inverse)
      }
      changed()
      return { result: ok(), label: step.label }
    },
    /** What the next undo would do, without doing it (the page uses it to also clear the draft an unpublish gave back). */
    nextUndo: (): Inverse | null => history.peek() ?? null,
    canUndo: () => history.size > 0,
    canRedo: () => redoStack.size > 0,
    /** The last reversible actions of everyone, newest last (the history panel). */
    history: (): HistoryEntry[] => deps.channel()?.history?.() ?? [],
    /**
     * Facilitator: puts the board structure back as it was before a history entry, as ordinary commands (the log stays
     * append-only). Nothing is sent when the plan is too long for the fold rate limit; `skipped` counts what stays as it is.
     */
    rewind(entryId: string): { result: BoardResult; sent: number; skipped: number } {
      const channel = deps.channel()
      const plan = channel?.rewindPlan?.(entryId)
      if (!channel || plan === undefined) return { result: err('offline'), sent: 0, skipped: 0 }
      if (!plan) return { result: err('not-found'), sent: 0, skipped: 0 }
      if (plan.tooMany) return { result: err('limit-reached'), sent: 0, skipped: plan.skipped }
      if (locked()) return { result: err('locked'), sent: 0, skipped: plan.skipped }
      // My own undo steps were computed from states that no longer hold.
      history.clear()
      redoStack.clear()
      changed()
      let sent = 0
      for (const c of plan.commands) {
        const r = send(c)
        if (!r.ok) return { result: r, sent, skipped: plan.skipped }
        sent++
      }
      return { result: ok(), sent, skipped: plan.skipped }
    },
    /** Adds one vote, checking locally what the participant can already know (budget, cap, phase). */
    addVote(kind: VotableKind, id: string): BoardResult {
      const view = deps.view()
      if (locked()) return err('locked')
      if (view?.settings.votingClosed) return err('voting-closed')
      if (view) {
        const item = kind === 'note' ? view.notes.find((n) => n.id === id) : view.groups.find((g) => g.id === id)
        if (!item) return err('not-found')
        if (!item.votable) return err('not-votable')
        if (view.votesLeft <= 0) return err('vote-limit')
        if (item.myVotes >= view.settings.maxVotesPerItem) return err('item-limit')
      }
      return send({ t: 'vote.add', kind, id })
    },
    /** Takes back one of my votes (undo) while voting is open. */
    removeVote(kind: VotableKind, id: string): BoardResult {
      const view = deps.view()
      if (locked()) return err('locked')
      if (view?.settings.votingClosed) return err('voting-closed')
      return send({ t: 'vote.remove', kind, id })
    },
    /** Up and down style: gives my up, my down, or takes my choice back (null). One choice per idea, no budget. */
    setChoice(kind: VotableKind, id: string, choice: 'up' | 'down' | null): BoardResult {
      const view = deps.view()
      if (locked()) return err('locked')
      if (view?.settings.votingClosed) return err('voting-closed')
      if (view) {
        const item = kind === 'note' ? view.notes.find((n) => n.id === id) : view.groups.find((g) => g.id === id)
        if (!item) return err('not-found')
        if (choice !== null && !item.votable) return err('not-votable')
      }
      return send({ t: choice === null ? 'vote.clear' : choice === 'up' ? 'vote.up' : 'vote.down', kind, id })
    },
    /** One vote on a note, on or off (agents and the simple one-vote-per-item mode). */
    toggleVote(noteId: string): BoardResult {
      const note = deps.view()?.notes.find((n) => n.id === noteId)
      return note && note.myVotes > 0 ? this.removeVote('note', noteId) : this.addVote('note', noteId)
    },
    /** Talk time: give the floor (facilitator), take it or give it back (participant). */
    giveFloor: (speaker: string, label: string | null) =>
      deps.view()?.settings.talkMode === 'off' ? err('invalid') : send({ t: 'talk.assign', speaker, label }),
    endTurn: () => send({ t: 'talk.end' }),
    takeFloor(): BoardResult {
      const s = deps.view()?.settings
      if (s && (s.talkMode === 'off' || !s.talkSelfStart)) return err('forbidden')
      return send({ t: 'talk.self' })
    },
    giveBackFloor: () => send({ t: 'talk.done' }),
    raiseHand: () => (deps.view()?.settings.talkMode === 'off' ? err('invalid') : send({ t: 'talk.raise' })),
    lowerHand: () => send({ t: 'talk.lower' }),
    passMic: () => (deps.view()?.settings.talkMode === 'off' ? err('invalid') : send({ t: 'talk.next' })),
    revealDrafts: (seconds?: number) => send({ t: 'drafts.reveal', ...(seconds ? { seconds } : {}) }),
    setRoti: (score: number) => send({ t: 'roti.set', score }),
    postChat: (text: string) => send({ t: 'chat.post', text }),
    /** Edit one of my own lines (change chat-message-controls); nobody else's, a facilitator included. */
    editChatMessage(id: string, text: string): BoardResult {
      const clean = text.trim()
      if (!clean || clean.length > CHAT_TEXT_MAX) return err('invalid')
      const view = deps.view()
      if (!view) return send({ t: 'chat.edit', id, text: clean })
      const m = view.chat?.find((x) => x.id === id)
      if (!m || m.removed) return err('not-found')
      return m.mine ? send({ t: 'chat.edit', id, text: clean }) : err('forbidden')
    },
    /** Delete my own line, or any line for a facilitator. */
    deleteChatMessage(id: string): BoardResult {
      const view = deps.view()
      if (!view) return send({ t: 'chat.delete', id })
      const m = view.chat?.find((x) => x.id === id)
      if (!m || m.removed) return err('not-found')
      return m.mine || view.access?.canSteer ? send({ t: 'chat.delete', id }) : err('forbidden')
    },
    clearChat: () => send({ t: 'chat.clear' }),
    setPresenting: (on: boolean) => send({ t: 'presenter.set', on }),
    setTurn: (columnId: string | null) => send({ t: 'turn.set', columnId }),
    closeVoting: () => send({ t: 'vote.close' }),
    reopenVoting: () => send({ t: 'vote.reopen' }),
    openVotingNow: (on = true) => send({ t: 'agenda.voteOpen', on }),
    goToClosing: () => send({ t: 'agenda.toClose' }),

    addColumn: (c: ColumnInput) =>
      (deps.view()?.columns.length ?? 0) >= LIMITS.maxColumns ? err('limit-reached') : send({ t: 'column.add', ...c }),
    updateColumn: (id: string, c: Partial<ColumnInput>) => send({ t: 'column.update', id, ...c }),
    deleteColumn: (id: string) =>
      (deps.view()?.columns.length ?? 2) <= 1 ? err('last-column') : send({ t: 'column.delete', id }),
    hideColumn: (id: string) => send({ t: 'column.hide', id }),
    showColumn: (id: string | null) => send({ t: 'column.show', id }),
    moveColumn: (id: string, toIndex: number) => send({ t: 'column.move', id, toIndex }),

    initBoard: (c: Omit<Extract<Command, { t: 'board.init' }>, 't'>) =>
      send({ t: 'board.init', openFacilitation: true, ...c }), // "Everyone facilitates" unless the setup says otherwise
    // `wipe: true` stays for peers that predate `mode`; migrate is refused by them (not-empty), never destructive.
    applyTemplate: (templateId: string, locale?: 'fr' | 'en', mode: 'wipe' | 'migrate' = 'wipe') =>
      send(
        mode === 'wipe'
          ? { t: 'template.apply', templateId, wipe: true, locale }
          : { t: 'template.apply', templateId, mode, locale },
      ),
    updateSettings: (patch: SettingsPatch) => send({ t: 'settings.update', ...patch }),
    resetBoard: () => send({ t: 'board.reset' }),
    destroyBoard: () => send({ t: 'board.destroy' }),

    addAction: (text: string, owner: string, due?: string, sourceNote?: string) =>
      send({ t: 'action.add', text, owner, ...(due ? { due } : {}), ...(sourceNote ? { sourceNote } : {}) }),
    updateAction: (id: string, patch: { text?: string; owner?: string; due?: string | null }) =>
      send({ t: 'action.update', id, ...patch }),
    setActionStatus: (id: string, status: ActionStatusName) => send({ t: 'action.status', id, status }),
    importActions: (items: ImportedAction[]) =>
      items.length ? send({ t: 'action.import', items: items.slice(0, LIMITS.maxImport) }) : ok(),
    setActionDone: (id: string, done: boolean) => send({ t: 'action.toggle', id, done }),
    deleteAction: (id: string) => send({ t: 'action.delete', id }),

    setAgenda: (
      phases: { kind: PhaseKindName; minutes: number; policy?: PhasePolicy }[],
      opts: { rules?: boolean; autoPublish?: boolean; chain?: boolean } = {},
    ) => send({ t: 'agenda.set', phases: phases.slice(0, LIMITS.maxPhases), ...opts }),
    agendaOptions: (opts: { rules?: boolean; autoPublish?: boolean; chain?: boolean }) =>
      send({ t: 'agenda.options', ...opts }),
    setPhasePolicy: (phase: string, policy: PhasePolicy) => send({ t: 'agenda.policy', phase, policy }),
    resetPhasePolicy: (phase: string) => send({ t: 'agenda.policy', phase, reset: true, policy: {} }),
    clearAgenda: () => send({ t: 'agenda.clear' }),
    startAgenda: () => send({ t: 'agenda.start' }),
    pauseAgenda: () => send({ t: 'agenda.pause' }),
    nextPhase: () => send({ t: 'agenda.next' }),
    advanceAgenda: (from: number) => send({ t: 'agenda.advance', from }),
    previousPhase: () => send({ t: 'agenda.prev' }),
    extendPhase: (minutes: number, borrow: boolean) => send({ t: 'agenda.extend', minutes, borrow }),
    endAgenda: () => send({ t: 'agenda.end' }),
    restartAgenda: () => send({ t: 'agenda.restart' }),

    startTimer: () => send({ t: 'timer.start' }),
    pauseTimer: () => send({ t: 'timer.pause' }),
    resetTimer: (minutes?: TimerMinutes, agendaClock?: boolean) => send({ t: 'timer.reset', minutes, agendaClock }),
    resetColumn: (id: string) => send({ t: 'column.reset', id }),
    resetVotes: () => send({ t: 'vote.reset' }),
  }
}

export type BoardCommands = ReturnType<typeof createBoardCommands>
