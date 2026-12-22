/**
 * Local workspaces (change team-workspaces): teams, projects and the actions saved from their retros.
 * Pure functions over a plain value; the web adapter persists it on the device. No server, no board content
 * beyond the action texts the person chose to save.
 */
import {
  DECK_LOOKS,
  DECK_NAME_MAX,
  type DeckLook,
  isValidDeck,
  type PhaseInput,
  type Velocity,
} from '@retroboard/domain'

/** What a team's next board starts with: the last format, theme, agenda and title it was created with. */
export interface TeamDefaults {
  templateId?: string
  themeId?: string
  agenda?: { phases: PhaseInput[]; rules: boolean; autoPublish: boolean; autoStart?: boolean; chain?: boolean }
  title?: string
  /** The deck a poker room of the team starts with: the id of a saved deck or of a family (change poker-deck-studio). */
  pokerDeck?: string
  at?: number
}
/** A poker deck a team keeps on this device (change poker-deck-studio, S8). */
export interface SavedDeck {
  id: string
  name: string
  look: DeckLook
  cards: string[]
  at: number
}
export interface Team {
  id: string
  name: string
  emoji: string
  color: string
  defaults?: TeamDefaults
  decks?: SavedDeck[]
  /** Points per workday and its switch (change poker-team-velocity); absent means the default, on at 1. */
  velocity?: Velocity
}
export interface SavedAction {
  text: string
  owner: string
  status: string
  due?: string
}
/** What a saved retro keeps for trends (change results-trends): the people on the board and its few recurring words. */
export interface RetroStats {
  participants: number
  keywords: string[]
}
export interface SavedRetro {
  /** Board room id, so saving the same board again replaces its entry. */
  boardId: string
  teamId: string
  project: string | null
  title: string
  at: number
  actions: SavedAction[]
  stats?: RetroStats
}
export interface Workspace {
  teams: Team[]
  lastTeamId: string | null
  retros: SavedRetro[]
  /** Team and project each board was created for, by room id (this device). */
  boards: Record<string, { teamId: string; project: string | null }>
  owners: string[]
}

export const EMPTY_WORKSPACE: Workspace = { teams: [], lastTeamId: null, retros: [], boards: {}, owners: [] }
export const MAX_RETROS_PER_TEAM = 12
const MAX_OWNERS = 40
export const MAX_DECKS = 12

export const TEAM_COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#9c36b5', '#e03131', '#0c8599'] as const
export const TEAM_EMOJIS = ['🚀', '🛠️', '🌱', '🎯', '🧪', '🧭'] as const

export function addTeam(ws: Workspace, name: string, id: string): { ws: Workspace; team: Team } {
  const n = ws.teams.length
  const team: Team = {
    id,
    name: name.trim().slice(0, 40) || 'Team',
    emoji: TEAM_EMOJIS[n % TEAM_EMOJIS.length]!,
    color: TEAM_COLORS[n % TEAM_COLORS.length]!,
  }
  return { ws: { ...ws, teams: [...ws.teams, team], lastTeamId: team.id }, team }
}

/** The team to use when none is chosen: the last one used, else the first. */
export const currentTeam = (ws: Workspace): Team | null =>
  ws.teams.find((t) => t.id === ws.lastTeamId) ?? ws.teams[0] ?? null

export const projectsOf = (ws: Workspace, teamId: string): string[] =>
  [...new Set(ws.retros.filter((r) => r.teamId === teamId && r.project).map((r) => r.project!))].sort((a, b) =>
    a.localeCompare(b),
  )

/** Makes a known team the one the next board belongs to; an unknown id changes nothing. */
export const switchTeam = (ws: Workspace, teamId: string): Workspace =>
  ws.teams.some((t) => t.id === teamId) ? { ...ws, lastTeamId: teamId } : ws

/** Remembers how the team created its latest board, so the next one starts the same way. */
export function setDefaults(ws: Workspace, teamId: string, defaults: TeamDefaults): Workspace {
  // The default deck is chosen on the poker pages: creating a board, which knows nothing of it, keeps it.
  return {
    ...ws,
    teams: ws.teams.map((t) =>
      t.id === teamId
        ? {
            ...t,
            defaults: {
              ...(t.defaults?.pokerDeck !== undefined ? { pokerDeck: t.defaults.pokerDeck } : {}),
              ...defaults,
            },
          }
        : t,
    ),
  }
}

/** The decks of a team that are decks: a record that came through a file or a sync is read as carefully as an event. */
export function decksOf(ws: Workspace, teamId: string): SavedDeck[] {
  const list = ws.teams.find((t) => t.id === teamId)?.decks
  if (!Array.isArray(list)) return []
  return list
    .filter(
      (d) =>
        !!d &&
        typeof d.id === 'string' &&
        typeof d.name === 'string' &&
        DECK_LOOKS.includes(d.look) &&
        isValidDeck(d.cards),
    )
    .slice(0, MAX_DECKS)
}

const withDecks = (ws: Workspace, teamId: string, change: (team: Team) => Team): Workspace => ({
  ...ws,
  teams: ws.teams.map((t) => (t.id === teamId ? change(t) : t)),
})

/**
 * Saves a deck to a team: a new one is added at the end, one with a known id is replaced in its place. Null when the team is unknown, the cards are
 * no deck, or the team already holds all the decks it can.
 */
export function saveDeck(ws: Workspace, teamId: string, deck: SavedDeck): Workspace | null {
  if (!ws.teams.some((t) => t.id === teamId) || !isValidDeck(deck.cards) || !DECK_LOOKS.includes(deck.look)) return null
  const held = decksOf(ws, teamId)
  const known = held.some((d) => d.id === deck.id)
  if (!known && held.length >= MAX_DECKS) return null
  const clean: SavedDeck = {
    id: deck.id,
    name: [...deck.name.trim()].slice(0, DECK_NAME_MAX).join(''),
    look: deck.look,
    cards: [...deck.cards],
    at: deck.at,
  }
  return withDecks(ws, teamId, (t) => ({
    ...t,
    decks: known ? held.map((d) => (d.id === deck.id ? clean : d)) : [...held, clean],
  }))
}

/** Removes a saved deck; a team whose default it was has no default left. */
export function removeDeck(ws: Workspace, teamId: string, id: string): Workspace {
  return withDecks(ws, teamId, (t) => {
    const { pokerDeck, ...defaults } = t.defaults ?? {}
    return { ...t, decks: decksOf(ws, teamId).filter((d) => d.id !== id), ...(pokerDeck === id ? { defaults } : {}) }
  })
}

/** The deck the team's next room starts with: a saved deck or a family. */
export function setDefaultDeck(ws: Workspace, teamId: string, id: string): Workspace {
  return withDecks(ws, teamId, (t) => ({ ...t, defaults: { ...t.defaults, pokerDeck: id } }))
}

export function assignBoard(ws: Workspace, boardId: string, teamId: string, project: string | null): Workspace {
  return {
    ...ws,
    lastTeamId: teamId,
    boards: { ...ws.boards, [boardId]: { teamId, project: project?.trim() || null } },
  }
}

export function rememberOwner(ws: Workspace, name: string): Workspace {
  const n = name.trim()
  if (!n) return ws
  return { ...ws, owners: [n, ...ws.owners.filter((o) => o.toLowerCase() !== n.toLowerCase())].slice(0, MAX_OWNERS) }
}

/** "Save actions for next time": replaces this board's entry, keeps the newest retros per team. */
export function saveRetro(ws: Workspace, retro: SavedRetro): Workspace {
  const others = ws.retros.filter((r) => r.boardId !== retro.boardId)
  const sameTeam = [...others.filter((r) => r.teamId === retro.teamId), retro]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_RETROS_PER_TEAM)
  return { ...ws, retros: [...others.filter((r) => r.teamId !== retro.teamId), ...sameTeam] }
}

export interface CarryCandidate extends SavedAction {
  from: string
  at: number
  project: string | null
}

const isOpen = (a: SavedAction) => a.status !== 'done' && a.status !== 'dropped'

/**
 * Open actions of the previous retros of one team (never another team's), newest retro first. An action that was
 * carried over and saved again shows once, from its latest retro. `project` narrows to that stream.
 */
export function carryOver(ws: Workspace, teamId: string, project?: string | null): CarryCandidate[] {
  const seen = new Set<string>()
  const out: CarryCandidate[] = []
  for (const r of ws.retros
    .filter((x) => x.teamId === teamId && (!project || x.project === project))
    .sort((a, b) => b.at - a.at)) {
    for (const a of r.actions) {
      // Stryker disable next-line MethodExpression: upper- and lower-casing both fold the same texts together
      const key = `${a.text.trim().toLowerCase()}|${a.owner.trim().toLowerCase()}`
      if (seen.has(key)) continue
      seen.add(key)
      if (isOpen(a)) out.push({ ...a, from: r.title, at: r.at, project: r.project })
    }
  }
  return out
}

/** The title and date of a team's latest retro (its saved boards or the defaults it was last created with). Null when there is none. */
export function lastSeries(ws: Workspace, teamId: string): { title: string; at: number } | null {
  const saved = ws.retros.filter((r) => r.teamId === teamId).sort((a, b) => b.at - a.at)[0]
  const made = ws.teams.find((t) => t.id === teamId)?.defaults
  if (made?.title && (made.at ?? 0) >= (saved?.at ?? 0)) return { title: made.title, at: made.at ?? 0 }
  return saved?.title ? { title: saved.title, at: saved.at } : null
}

/** Suggested title for the next retro of a team: "Sprint 42" becomes "Sprint 43". Null when there is nothing to follow. */
export function nextTitle(ws: Workspace, teamId: string): string | null {
  const last = lastSeries(ws, teamId)
  return last ? bumpNumber(last.title.trim()) : null
}

const isDigit = (c: string) => c >= '0' && c <= '9'

/** Adds `by` (one by default) to the last number of a title, keeping what surrounds it; null when there is no number. Linear scan, no regex. */
export function bumpNumber(title: string, by = 1): string | null {
  let end = title.length
  // Stryker disable next-line EqualityOperator: at index 0, charAt(-1) is empty, so one extra step ends on the same null
  while (end > 0 && !isDigit(title.charAt(end - 1))) end--
  let start = end
  // Stryker disable next-line ConditionalExpression,EqualityOperator: charAt(-1) is empty and not a digit, so the bound check is redundant
  while (start > 0 && isDigit(title.charAt(start - 1))) start--
  if (start === end) return null
  return `${title.slice(0, start)}${Number(title.slice(start, end)) + by}${title.slice(end)}`
}
