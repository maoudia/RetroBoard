import type { ColumnIcon } from './icons'
import type { LIMITS } from './limits'
import type { VoteStyle } from './types'

/**
 * Board commands as the domain understands them (already validated and normalised).
 * The wire schemas in @retroboard/protocol must produce exactly these shapes; a type test guards it.
 */
export type Locale = 'fr' | 'en'
export type TimerMinutes = (typeof LIMITS.timerMinutes)[number]
export type VotableKind = 'note' | 'cluster'
/** Votes a facilitator publishes for one item when it reveals a sealed ballot. */
export interface RevealCount {
  kind: VotableKind
  id: string
  votes: number
}
export type PhaseKindName =
  | 'checkin'
  | 'review'
  | 'write'
  | 'group'
  | 'vote'
  | 'rank'
  | 'actions'
  | 'close'
  | 'estimate'
export type ActionStatusName = 'todo' | 'doing' | 'done' | 'blocked' | 'dropped'
/** An action carried over from a previous retro (team profile, board file, JSON or CSV export). */
export interface ImportedAction {
  text: string
  owner: string
  status: ActionStatusName
  due?: string
  from?: string
}
export interface CloneColumn {
  title: string
  subtitle?: string
  icon?: ColumnIcon
  color?: number
  votable?: boolean
}
export interface NewNote {
  columnId: string
  text: string
  color?: number
}

export type Command =
  | { t: 'note.add'; columnId: string; text: string; color?: number }
  | { t: 'note.addMany'; items: NewNote[] }
  | { t: 'note.edit'; id: string; text: string }
  | { t: 'note.delete'; id: string }
  | { t: 'note.unpublish'; id: string }
  | { t: 'note.move'; id: string; columnId: string }
  | { t: 'note.color'; id: string; color: number }
  | { t: 'note.group'; id: string; ontoId: string }
  | { t: 'note.ungroup'; id: string }
  | { t: 'note.freeze'; id: string }
  | { t: 'note.unfreeze'; id: string }
  | { t: 'note.pin'; id: string }
  | { t: 'note.approve'; id: string }
  | { t: 'note.unpin'; id: string }
  | { t: 'group.rename'; id: string; title: string }
  | { t: 'group.recolor'; id: string; color: number }
  | { t: 'group.dissolve'; id: string }
  | { t: 'group.merge'; id: string; ontoId: string }
  | { t: 'group.move'; id: string; columnId: string }
  | { t: 'vote.toggle'; id: string }
  | { t: 'vote.add'; kind: VotableKind; id: string }
  | { t: 'vote.remove'; kind: VotableKind; id: string }
  | { t: 'vote.up'; kind: VotableKind; id: string }
  | { t: 'vote.down'; kind: VotableKind; id: string }
  | { t: 'vote.clear'; kind: VotableKind; id: string }
  | { t: 'vote.seal'; sealed: string }
  | { t: 'vote.unseal'; sealed: string }
  | { t: 'vote.reveal'; counts: RevealCount[] }
  | { t: 'drafts.reveal'; seconds?: number }
  | { t: 'vote.close' }
  | { t: 'vote.reopen' }
  | { t: 'column.add'; title: string; subtitle?: string; icon?: ColumnIcon; color?: number; votable?: boolean }
  | { t: 'column.hide'; id: string }
  | { t: 'column.show'; id: string | null }
  | {
      t: 'column.update'
      id: string
      title?: string
      subtitle?: string
      icon?: ColumnIcon
      color?: number
      votable?: boolean
    }
  | { t: 'column.delete'; id: string }
  | { t: 'column.move'; id: string; toIndex: number }
  | {
      t: 'board.init'
      templateId: string
      themeId: string
      title?: string
      locale?: Locale
      openFacilitation?: boolean
      announceArrivals?: boolean
      announcePublish?: boolean
      voteStyle?: VoteStyle
      /** Votable flag per template column, in order (overrides the format's defaults). */ votable?: boolean[]
      /** A cloned board: its own columns replace the format's (change feedback-wave-7). */ columns?: CloneColumn[]
    }
  /** `wipe: true` is the older spelling of mode `wipe`; `migrate` keeps notes, clusters and votes (change board-type-migration). */
  | { t: 'template.apply'; templateId: string; wipe?: boolean; mode?: 'wipe' | 'migrate'; locale?: Locale }
  | {
      t: 'settings.update'
      title?: string
      voteLimit?: number
      maxVotesPerItem?: number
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
      actionMode?: 'checkbox' | 'workflow'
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
  | { t: 'action.add'; text: string; owner: string; due?: string; sourceNote?: string }
  | { t: 'action.update'; id: string; text?: string; owner?: string; due?: string | null }
  | { t: 'action.status'; id: string; status: ActionStatusName }
  | { t: 'action.import'; items: ImportedAction[] }
  | { t: 'action.toggle'; id: string; done: boolean }
  | { t: 'action.delete'; id: string }
  | { t: 'timer.start' }
  | { t: 'timer.pause' }
  | { t: 'timer.reset'; minutes?: TimerMinutes; agendaClock?: boolean }
  | { t: 'board.reset' }
  | { t: 'board.destroy' }
  | { t: 'column.reset'; id: string }
  | { t: 'vote.reset' }
  | { t: 'roti.set'; score: number }
  | { t: 'chat.post'; text: string }
  | { t: 'chat.edit'; id: string; text: string }
  | { t: 'chat.delete'; id: string }
  | { t: 'chat.clear' }
  | { t: 'turn.set'; columnId: string | null }
  | { t: 'presenter.set'; on: boolean }
  | { t: 'talk.assign'; speaker: string; label: string | null }
  | { t: 'talk.end' }
  | { t: 'talk.self' }
  | { t: 'talk.done' }
  | { t: 'talk.raise' }
  | { t: 'talk.lower' }
  | { t: 'talk.next' }
  | {
      t: 'agenda.set'
      phases: {
        kind: PhaseKindName
        minutes: number
        policy?: Partial<Record<'write' | 'publish' | 'group' | 'vote' | 'actions' | 'freeze', boolean>>
      }[]
      rules?: boolean
      autoPublish?: boolean
      chain?: boolean
    }
  | { t: 'agenda.options'; rules?: boolean; autoPublish?: boolean; chain?: boolean }
  | { t: 'agenda.advance'; from: number }
  | { t: 'agenda.clear' }
  | { t: 'agenda.voteOpen'; on: boolean }
  | {
      t: 'agenda.policy'
      phase: string
      reset?: boolean
      policy: Partial<Record<'write' | 'publish' | 'group' | 'vote' | 'actions' | 'freeze', boolean>>
    }
  | { t: 'agenda.toClose' }
  | { t: 'agenda.start' }
  | { t: 'agenda.pause' }
  | { t: 'agenda.next' }
  | { t: 'agenda.prev' }
  | { t: 'agenda.extend'; minutes: number; borrow: boolean }
  | { t: 'agenda.end' }
  | { t: 'agenda.restart' }

export type CommandType = Command['t']
