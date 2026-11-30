import { dayjs, daysUntil } from '@/utils/dates'
import { DAY_MARKS } from '@/utils/milestones'

/** How long a couple has been together: whole years, months and days, plus totals. null before the anniversary or without one. */
export function togetherBreakdown(anniversary, today = dayjs()) {
  if (!anniversary) return null
  const a = dayjs(anniversary).startOf('day')
  const t = today.startOf('day')
  if (!a.isValid() || t.isBefore(a)) return null
  const years = t.diff(a, 'year')
  const afterYears = a.add(years, 'year')
  const months = t.diff(afterYears, 'month')
  const afterMonths = afterYears.add(months, 'month')
  const days = t.diff(afterMonths, 'day')
  const total = t.diff(a, 'day')
  return { years, months, days, totalDays: total, weeks: Math.floor(total / 7), hours: total * 24 }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "1 year, 2 months, 5 days": zero parts are skipped; the very first day reads "Day one". */
export function formatBreakdown(b) {
  if (!b) return ''
  const parts = [b.years && plural(b.years, 'year'), b.months && plural(b.months, 'month'), b.days && plural(b.days, 'day')].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Day one'
}

/**
 * Milestones on the way: the day it began, every 100-day style mark, every monthsary and every anniversary.
 * Returns the last `past` ones already reached and the next `next` ones (today counts as upcoming, left = 0).
 * Day marks that land within two days of a monthsary/anniversary are dropped (365 days is just the anniversary).
 */
export function journey(anniversary, { today = dayjs(), past = 3, next = 4 } = {}) {
  if (!anniversary) return { past: [], upcoming: [] }
  const t = today.startOf('day')
  const start = dayjs(anniversary).startOf('day')
  if (!start.isValid() || t.isBefore(start.subtract(1, 'day'))) return { past: [], upcoming: [] }

  const items = [{ key: 'start', kind: 'start', icon: '💞', title: 'The day it all began', date: start }]
  const monthsNow = (t.year() - start.year()) * 12 + (t.month() - start.month())
  for (let n = 1; n <= monthsNow + 14; n++) {
    const date = start.add(n, 'month')
    if (n % 12 === 0) items.push({ key: `anniv-${n / 12}`, kind: 'anniversary', icon: '💍', title: `${n / 12}-year anniversary`, date })
    else items.push({ key: `month-${n}`, kind: 'monthsary', icon: '🌙', title: `${n}-month monthsary`, date })
  }
  const occasions = items.filter((i) => i.kind !== 'start')
  for (const n of DAY_MARKS) {
    const date = start.add(n, 'day')
    if (occasions.some((o) => Math.abs(o.date.diff(date, 'day')) <= 2)) continue
    items.push({ key: `days-${n}`, kind: 'days', icon: '🎈', title: `${n.toLocaleString()} days together`, date })
  }

  const withLeft = items.map((i) => ({ ...i, left: daysUntil(i.date, t) })).sort((a, b) => a.date.valueOf() - b.date.valueOf())
  return {
    past: withLeft.filter((i) => i.left < 0).slice(-past),
    upcoming: withLeft.filter((i) => i.left >= 0).slice(0, next),
  }
}

/** Progress (0..1) from the previous monthsary/anniversary to the next one, for a "how close" bar. */
export function progressToNext(anniversary, kind, today = dayjs()) {
  if (!anniversary) return null
  const t = today.startOf('day')
  const start = dayjs(anniversary).startOf('day')
  const unit = kind === 'anniversary' ? 'year' : 'month'
  if (t.isBefore(start)) return 0
  const done = t.diff(start, unit)
  const prev = start.add(done, unit)
  const nextDate = start.add(done + 1, unit)
  const span = nextDate.diff(prev, 'day') || 1
  return Math.min(1, Math.max(0, t.diff(prev, 'day') / span))
}
