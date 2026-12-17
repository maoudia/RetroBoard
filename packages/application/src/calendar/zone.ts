/** Wall-clock to epoch conversions for calendar imports: a named zone (Intl, no tz database bundled), a fixed offset, or the device zone. */

export interface Wall {
  y: number
  mo: number
  d: number
  h: number
  mi: number
  s: number
}

/** Offset of a named zone at an instant, in ms (positive east of UTC). Throws RangeError for an unknown zone. */
function zoneOffsetMs(epoch: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(epoch))
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return (
    Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) -
    Math.floor(epoch / 1000) * 1000
  )
}

/** Windows zone names (Outlook) that Intl does not know, mapped to the IANA zone with the same rules. */
const WINDOWS_ZONES: Record<string, string> = {
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Central Europe Standard Time': 'Europe/Budapest',
  'GMT Standard Time': 'Europe/London',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Pacific Standard Time': 'America/Los_Angeles',
  UTC: 'UTC',
}

/** The IANA name Intl accepts for a zone as written in a calendar, or null when it is unknown. */
export function knownZone(name: string): string | null {
  const zone = WINDOWS_ZONES[name] ?? name
  try {
    zoneOffsetMs(0, zone)
    return zone
  } catch {
    return null
  }
}

/** Epoch of a wall-clock time in a named zone (checked twice around a daylight-saving change). */
export function zonedEpoch(w: Wall, zone: string): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s)
  return guess - zoneOffsetMs(guess - zoneOffsetMs(guess, zone), zone)
}

/** Epoch of a wall-clock time at a fixed offset in minutes east of UTC. */
export const offsetEpoch = (w: Wall, minutes: number): number =>
  Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - minutes * 60_000

/** Epoch of a wall-clock time on this device. */
export const localEpoch = (w: Wall): number => new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s).getTime()
