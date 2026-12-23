export type Repeat = 'once' | 'daily' | 'weekly'
export type Schedule = { repeat: Repeat; weekdays: number; startsOn: string; dueOn: string | null }

const DAY = 86_400_000
const MINUTE = 60_000

const formatters = new Map<string, Intl.DateTimeFormat>()
function wallClock(at: number, timezone: string) {
  let formatter = formatters.get(timezone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    formatters.set(timezone, formatter)
  }
  const part = Object.fromEntries(formatter.formatToParts(at).map(({ type, value }) => [type, Number(value)])) as Record<string, number>
  return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!)
}

const isoDate = (time: number) => new Date(time).toISOString().slice(0, 10)
export const addDays = (day: string, count: number) => isoDate(Date.parse(day) + count * DAY)
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

export const dayOf = (at: number, timezone: string, dayStart: number) => isoDate(wallClock(at, timezone) - dayStart * MINUTE)

export function dayEndsAt(day: string, timezone: string, dayStart: number) {
  const target = Date.parse(addDays(day, 1)) + dayStart * MINUTE
  let at = target
  // The offset at the guess can differ from the offset at the answer around a clock change.
  for (let i = 0; i < 2; i++) at = target - (wallClock(at, timezone) - at)
  return at
}

export function isTimezone(timezone: string) {
  try {
    return Boolean(Intl.DateTimeFormat('en-US', { timeZone: timezone }))
  } catch {
    return false
  }
}

/** Bit 0 is Sunday. Null means the quest has no occurrence today. */
export function occurrenceOn(day: string, quest: Schedule): string | null {
  if (quest.repeat === 'once') return quest.startsOn
  if (quest.dueOn !== null && quest.dueOn < day) return null
  if (quest.repeat === 'weekly' && !(quest.weekdays & (1 << new Date(day).getUTCDay()))) return null
  return day
}

const xpForNext = (level: number) => 100 + 50 * (level - 1)

export function levelFor(xp: number) {
  let level = 1
  let current = xp
  while (current >= xpForNext(level)) current -= xpForNext(level++)
  return { level, xp, current, needed: xpForNext(level) }
}

export const MIN_DAYS_FOR_AVERAGE = 3
export const AVERAGE_WINDOW = 7

export function dailyAverage(pointsInWindow: number, firstDay: string | null, today: string) {
  if (firstDay === null) return null
  const days = daysBetween(firstDay, today) + 1
  return days < MIN_DAYS_FOR_AVERAGE || pointsInWindow <= 0 ? null : pointsInWindow / Math.min(days, AVERAGE_WINDOW)
}
