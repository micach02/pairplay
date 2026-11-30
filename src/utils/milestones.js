import { dayjs, daysUntil, nextOccurrence } from '@/utils/dates'
import { nextMonthsary } from '@/utils/calendar'

export const DAY_MARKS = [100, 200, 300, 365, 500, 730, 1000, 1095, 1461, 1826, 2000, 3650]

/**
 * Upcoming relationship milestones: day-count marks since the anniversary,
 * the next anniversary, and calendar events, soonest first.
 */
export function upcomingMilestones({ anniversary, events = [], today = dayjs(), limit = 4, horizonDays = 400 }) {
  const out = []
  const t = today.startOf('day')

  if (anniversary) {
    const start = dayjs(anniversary).startOf('day')
    for (const n of DAY_MARKS) {
      const date = start.add(n, 'day')
      const left = daysUntil(date, t)
      if (left >= 0 && left <= horizonDays) {
        out.push({ key: `days-${n}`, icon: '🎈', title: `${n.toLocaleString()} days together`, date, left })
      }
    }
    const next = nextOccurrence(anniversary, true, t)
    const years = next.diff(start, 'year')
    if (years >= 1) {
      const left = daysUntil(next, t)
      if (left <= horizonDays) out.push({ key: `anniv-${years}`, icon: '💍', title: `${years}-year anniversary`, date: next, left })
    }
    const ms = nextMonthsary(anniversary, t)
    if (ms && ms.left <= horizonDays) out.push({ key: `monthsary-${ms.n}`, icon: '💞', title: `${ms.n}-month monthsary`, date: ms.date, left: ms.left })
  }

  for (const e of events) {
    const date = nextOccurrence(e.event_date, e.repeats_yearly, t)
    const left = daysUntil(date, t)
    if (left >= 0 && left <= horizonDays) {
      const icon = { anniversary: '💍', birthday: '🎂', special: '✨', custom: '📌' }[e.kind] || '📌'
      out.push({ key: `event-${e.id}`, icon, title: e.title, date, left })
    }
  }

  return out.sort((a, b) => a.left - b.left).slice(0, limit)
}

export const relativeDay = (left) => (left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : `In ${left} days`)
