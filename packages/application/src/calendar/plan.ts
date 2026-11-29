/** What an imported meeting changes around the board: the start reminder and the sprint number (change calendar-agenda-import). */
import { MIN } from '@retroboard/domain'
import type { MeetingInfo } from './ics'
import { bumpNumber } from '../team/workspace'

export const REMINDER_LEAD_MS = 5 * MIN
/** A reminder further away than this is not armed: the page will not stay open that long. */
export const REMINDER_HORIZON_MS = 24 * 60 * MIN

/** Milliseconds until the "starts in 5 minutes" reminder is due (0 when already inside the window), or null when there is nothing to arm. */
export function reminderDelayMs(start: number | null, now: number, leadMs: number = REMINDER_LEAD_MS): number | null {
  if (start === null || start <= now || start - now > REMINDER_HORIZON_MS) return null
  return Math.max(0, start - leadMs - now)
}

const WEEK_MS = 7 * 24 * 60 * MIN

/**
 * The title of the board. The invitation's own title stands when it carries a number or does not repeat weekly; otherwise the
 * team's last title moves on by the sprints the recurrence has gone through since (every 2 weeks, 28 days later: +2).
 */
export function meetingTitle(meeting: MeetingInfo, last: { title: string; at: number } | null): string | null {
  const own = meeting.title
  const rule = meeting.recurrence
  if (!last || !rule || rule.freq !== 'WEEKLY' || (own && /\d/.test(own))) return own
  const elapsed = meeting.start === null ? 0 : Math.round((meeting.start - last.at) / (rule.interval * WEEK_MS))
  return bumpNumber(last.title.trim(), Math.max(1, elapsed)) ?? own
}
