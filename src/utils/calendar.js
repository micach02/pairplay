import { dayjs } from '@/utils/dates'

/**
 * Expand stored events (+ the couple's anniversary) into the occurrences that fall in
 * the month containing `month`. Yearly events recur on the same month/day (Feb 29 -> Feb 28 in non-leap years).
 */
export function occurrencesInMonth(events, anniversary, month) {
  const start = month.startOf('month')
  const out = []
  const add = (e, date) => out.push({ ...e, date, key: `${e.id}-${date.format('YYYY-MM-DD')}` })

  const all = [...events]
  if (anniversary) all.push({ id: 'anniversary', title: 'Our anniversary 💍', kind: 'anniversary', event_date: anniversary, repeats_yearly: true, synthetic: true })

  for (const e of all) {
    const base = dayjs(e.event_date)
    if (!e.repeats_yearly) {
      if (base.isSame(start, 'month')) add(e, base)
    } else if (base.month() === start.month() && !base.isAfter(start.endOf('month'), 'day') && base.year() <= start.year()) {
      const day = Math.min(base.date(), start.daysInMonth())
      add(e, start.date(day))
    }
  }
  return out.sort((a, b) => a.date.valueOf() - b.date.valueOf())
}

/** 6x7 grid of days (Sunday-first) for the month containing `month`. */
export function monthGrid(month) {
  const first = month.startOf('month')
  const gridStart = first.subtract(first.day(), 'day')
  return Array.from({ length: 42 }, (_, i) => gridStart.add(i, 'day'))
}
