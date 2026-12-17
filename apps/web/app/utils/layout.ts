/** Layout choices kept per screen class on this device (change device-layout-prefs). Pure data helpers. */
export type ScreenClass = 'phone' | 'tablet' | 'desktop' | 'wall'
export const SCREEN_CLASSES: readonly ScreenClass[] = ['phone', 'tablet', 'desktop', 'wall']
export type Density = 'comfortable' | 'compact' | 'dense'
export const DENSITIES: readonly Density[] = ['comfortable', 'compact', 'dense']

/** Note zoom in percent (change postit-visual-system, task 1.3): the notes of a board get wider and their text larger or smaller; the text floor stays. */
export const ZOOM_STEPS: readonly number[] = [80, 90, 100, 115, 130, 150]
export const DEFAULT_ZOOM = 100

/** The step after `now` in `dir`, stopping at both ends; a value between steps (a hand-edited store) snaps to the nearest one first. */
export function stepZoom(now: number, dir: 1 | -1): number {
  const at = ZOOM_STEPS.reduce((best, z, i) => (Math.abs(z - now) < Math.abs(ZOOM_STEPS[best]! - now) ? i : best), 0)
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, at + dir))]!
}

/** The next density, wrapping from the last back to the first. */
export const nextDensity = (d: Density): Density => DENSITIES[(DENSITIES.indexOf(d) + 1) % DENSITIES.length]!

export interface ClassLayout {
  density?: Density
  /** Note zoom in percent, one of ZOOM_STEPS; absent = 100. */
  zoom?: number
  focusStyle?: 'centre' | 'accordion'
  /** Side of the chat drawer and whether the filter bar is open (change device-layout-prefs). */
  chatSide?: 'left' | 'right'
  filterOpen?: boolean
  /** Writing areas folded to a handle (change board-layout-v2). */
  writingHidden?: boolean
  /** board room id -> column id -> size */
  sizes: Record<string, Record<string, string>>
  /** board room id -> writing area size */
  write: Record<string, string>
  /** board room id -> column id -> width in px set by dragging (change board-layout-v2); a preset clears it. */
  widths?: Record<string, Record<string, number>>
  /** board room id -> writing field height in px set by dragging (change board-layout-v2); a preset clears it. */
  writeH?: Record<string, number>
  /** board room id -> column id -> writing size of that column alone; the room size is the default (change toast-notifications-v2). */
  writeCol?: Record<string, Record<string, string>>
  /** board room id -> column id -> writing field height in px of that column alone. */
  writeHCol?: Record<string, Record<string, number>>
  /** board room id -> column ids whose writing area is folded (change ux-irritants-wave-2). */
  writeOff?: Record<string, string[]>
}
export type LayoutBook = Partial<Record<ScreenClass, ClassLayout>>

export const LAYOUT_KEY = 'retroboard:layout'

/** Phone under 600 px, tablet under 1024, desktop under 2200, wall (TV, meeting room) above. */
export function classOf(width: number): ScreenClass {
  return width < 600 ? 'phone' : width < 1024 ? 'tablet' : width < 2200 ? 'desktop' : 'wall'
}

const empty = (): ClassLayout => ({ sizes: {}, write: {} })
export const layoutOf = (book: LayoutBook, cls: ScreenClass): ClassLayout => book[cls] ?? empty()

/** Returns a new book; never mutates the input. */
export function withLayout(book: LayoutBook, cls: ScreenClass, patch: Partial<ClassLayout>): LayoutBook {
  return { ...book, [cls]: { ...layoutOf(book, cls), ...patch } }
}

export function setSize(book: LayoutBook, cls: ScreenClass, room: string, columnId: string, size: string): LayoutBook {
  const cur = layoutOf(book, cls)
  const rest = Object.fromEntries(Object.entries(cur.sizes[room] ?? {}).filter(([k]) => k !== columnId))
  const next = size === 'normal' ? rest : { ...rest, [columnId]: size }
  return withLayout(book, cls, { sizes: { ...cur.sizes, [room]: next } })
}

export function setWrite(book: LayoutBook, cls: ScreenClass, room: string, size: string): LayoutBook {
  const cur = layoutOf(book, cls)
  const writeH = Object.fromEntries(Object.entries(cur.writeH ?? {}).filter(([k]) => k !== room))
  return withLayout(book, cls, { write: { ...cur.write, [room]: size }, writeH })
}

export const MIN_WRITE_PX = 40
export const MAX_WRITE_PX = 420

/** Writing field height set by dragging (null clears it back to the preset). Clamped; never mutates the input. */
export function setWriteHeight(book: LayoutBook, cls: ScreenClass, room: string, px: number | null): LayoutBook {
  const cur = layoutOf(book, cls)
  const rest = Object.fromEntries(Object.entries(cur.writeH ?? {}).filter(([k]) => k !== room))
  const next = px === null ? rest : { ...rest, [room]: Math.round(Math.max(MIN_WRITE_PX, Math.min(MAX_WRITE_PX, px))) }
  return withLayout(book, cls, { writeH: next })
}

/** Fold or unfold the writing area of one column. Never mutates the input. */
export function setColumnWriteHidden(
  book: LayoutBook,
  cls: ScreenClass,
  room: string,
  columnId: string,
  hidden: boolean,
): LayoutBook {
  const cur = layoutOf(book, cls)
  const rest = (cur.writeOff?.[room] ?? []).filter((id) => id !== columnId)
  return withLayout(book, cls, { writeOff: { ...(cur.writeOff ?? {}), [room]: hidden ? [...rest, columnId] : rest } })
}

/** Writing size of one column (null: follow the room size). A size of its own replaces a height dragged on that column. */
export function setColumnWrite(
  book: LayoutBook,
  cls: ScreenClass,
  room: string,
  columnId: string,
  size: string | null,
): LayoutBook {
  const cur = layoutOf(book, cls)
  const without = <T>(m: Record<string, T> | undefined) =>
    Object.fromEntries(Object.entries(m ?? {}).filter(([k]) => k !== columnId))
  const sizes = size === null ? without(cur.writeCol?.[room]) : { ...without(cur.writeCol?.[room]), [columnId]: size }
  return withLayout(book, cls, {
    writeCol: { ...(cur.writeCol ?? {}), [room]: sizes },
    writeHCol: { ...(cur.writeHCol ?? {}), [room]: without(cur.writeHCol?.[room]) },
  })
}

/** Writing field height of one column set by dragging (null clears it). Clamped; never mutates the input. */
export function setColumnWriteHeight(
  book: LayoutBook,
  cls: ScreenClass,
  room: string,
  columnId: string,
  px: number | null,
): LayoutBook {
  const cur = layoutOf(book, cls)
  const rest = Object.fromEntries(Object.entries(cur.writeHCol?.[room] ?? {}).filter(([k]) => k !== columnId))
  const next =
    px === null ? rest : { ...rest, [columnId]: Math.round(Math.max(MIN_WRITE_PX, Math.min(MAX_WRITE_PX, px))) }
  return withLayout(book, cls, { writeHCol: { ...(cur.writeHCol ?? {}), [room]: next } })
}

/** One size for every writing area of the room: the room size changes and every column of its own is cleared. */
export function setAllWrite(book: LayoutBook, cls: ScreenClass, room: string, size: string): LayoutBook {
  const next = setWrite(book, cls, room, size)
  const cur = layoutOf(next, cls)
  return withLayout(next, cls, {
    writeCol: { ...(cur.writeCol ?? {}), [room]: {} },
    writeHCol: { ...(cur.writeHCol ?? {}), [room]: {} },
  })
}

export const resetClass = (book: LayoutBook, cls: ScreenClass): LayoutBook => {
  const { [cls]: _gone, ...rest } = book
  return rest
}

/** Copy the layout of another class onto this one (deep copy). */
export const copyClass = (book: LayoutBook, from: ScreenClass, to: ScreenClass): LayoutBook =>
  from === to || !book[from] ? book : { ...book, [to]: structuredClone(layoutOf(book, from)) }

/**
 * Migration: column and writing sizes saved before this change were per board only (`rb.colsize.<room>`,
 * `rb.writesize.<room>`). They are read as the layout of every class that has no choice of its own.
 */
export function legacySizes(
  room: string,
  get: <T>(key: string, fallback: T) => T,
): { sizes: Record<string, string>; write: string | null } {
  return {
    sizes: get<Record<string, string>>(`rb.colsize.${room}`, {}),
    write: get<string | null>(`rb.writesize.${room}`, null),
  }
}

/** Column width set by dragging; null removes it (a preset was picked). Clamped to a usable range. */
export const MIN_COL_PX = 200
export const MAX_COL_PX = 1400
export function setWidth(
  book: LayoutBook,
  cls: ScreenClass,
  room: string,
  columnId: string,
  px: number | null,
): LayoutBook {
  const cur = layoutOf(book, cls)
  const all = cur.widths ?? {}
  const rest = Object.fromEntries(Object.entries(all[room] ?? {}).filter(([k]) => k !== columnId))
  const next = px === null ? rest : { ...rest, [columnId]: Math.round(Math.min(MAX_COL_PX, Math.max(MIN_COL_PX, px))) }
  return withLayout(book, cls, { widths: { ...all, [room]: next } })
}
