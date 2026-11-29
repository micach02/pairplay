import { dayjs, daysUntil, nextOccurrence } from '@/utils/dates'

/**
 * Whole calendar months from the anniversary's month to `month`'s month.
 * The monthsary of month n falls on the anniversary day (clamped to the month's last day, like Postgres/dayjs:
 * Jan 31 -> Feb 28). Every 12th month is the ANNIVERSARY itself.
 */
export const monthsBetween = (anniversary, month) => {
  const a = dayjs(anniversary)
  return (month.year() - a.year()) * 12 + (month.month() - a.month())
}

/** Monthsary or anniversary falling in the month containing `month`, or null. n = months (or years for an anniversary). */
export function occasionInMonth(anniversary, month) {
  if (!anniversary) return null
  const n = monthsBetween(anniversary, month)
  if (n < 0) return null
  const date = dayjs(anniversary).startOf('day').add(n, 'month')
  const isAnniversary = n % 12 === 0
  return { date, kind: isAnniversary ? 'anniversary' : 'monthsary', n: isAnniversary ? n / 12 : n }
}

/**
 * Expand stored events (+ the couple's anniversary and every monthsary) into the occurrences that fall in
 * the month containing `month`. Yearly events recur on the same month/day (Feb 29 -> Feb 28 in non-leap years).
 */
export function occurrencesInMonth(events, anniversary, month) {
  const start = month.startOf('month')
  const out = []
  const add = (e, date) => out.push({ ...e, date, key: `${e.id}-${date.format('YYYY-MM-DD')}` })

  for (const e of events) {
    const base = dayjs(e.event_date)
    if (!e.repeats_yearly) {
      if (base.isSame(start, 'month')) add(e, base)
    } else if (base.month() === start.month() && !base.isAfter(start.endOf('month'), 'day') && base.year() <= start.year()) {
      const day = Math.min(base.date(), start.daysInMonth())
      add(e, start.date(day))
    }
  }

  const occ = occasionInMonth(anniversary, start)
  if (occ?.kind === 'anniversary') {
    add({ id: 'anniversary', title: 'Our anniversary 💍', kind: 'anniversary', event_date: anniversary, repeats_yearly: true, synthetic: true, n: occ.n, short: 'Anniversary' }, occ.date)
  } else if (occ) {
    add({ id: 'monthsary', title: `Our ${occ.n}-month monthsary 💞`, kind: 'monthsary', event_date: anniversary, synthetic: true, n: occ.n, short: `${occ.n}-month` }, occ.date)
  }
  return out.sort((a, b) => a.date.valueOf() - b.date.valueOf())
}

/** Next monthsary (a month count that is not a whole year) today or later; null without an anniversary. */
export function nextMonthsary(anniversary, today = dayjs()) {
  if (!anniversary) return null
  const t = today.startOf('day')
  const a = dayjs(anniversary).startOf('day')
  for (let n = Math.max(1, monthsBetween(anniversary, t)); n < Math.max(1, monthsBetween(anniversary, t)) + 14; n++) {
    const date = a.add(n, 'month')
    if (n % 12 !== 0 && !date.isBefore(t)) return { date, n, left: daysUntil(date, t) }
  }
  return null
}

/** The next anniversary (today or later), counted in years; null when the anniversary is not at least a year away/past. */
export function nextAnniversary(anniversary, today = dayjs()) {
  if (!anniversary) return null
  const t = today.startOf('day')
  const date = nextOccurrence(anniversary, true, t)
  return { date, years: date.diff(dayjs(anniversary).startOf('day'), 'year'), left: daysUntil(date, t) }
}

/** 6x7 grid of days (Sunday-first) for the month containing `month`. */
export function monthGrid(month) {
  const first = month.startOf('month')
  const gridStart = first.subtract(first.day(), 'day')
  return Array.from({ length: 42 }, (_, i) => gridStart.add(i, 'day'))
}
