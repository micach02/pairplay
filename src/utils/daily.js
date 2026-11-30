import { dayjs } from '@/utils/dates'

/** Questions change at midnight UTC. Returns the time left as { hours, minutes, label } ("5h 12m", "42m"). */
export function timeToNextQuestion(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  const mins = Math.max(1, Math.ceil((next - now.getTime()) / 60000))
  const hours = Math.floor(mins / 60)
  const minutes = mins % 60
  return { hours, minutes, label: hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m` }
}

/** Today's date as the server sees it (UTC), 'YYYY-MM-DD'. */
export const utcToday = (now = new Date()) => now.toISOString().slice(0, 10)

const day = (d) => String(d).slice(0, 10)

/**
 * The last seven days: which ones you answered, and which ones you both answered ("together").
 * `today` is the current question's state (so an answer given a moment ago counts before the history reloads).
 */
export function weekSummary(history, today, now = dayjs()) {
  const days = Array.from({ length: 7 }, (_, i) => now.subtract(6 - i, 'day').format('YYYY-MM-DD'))
  const mine = new Set()
  const together = new Set()
  for (const h of history ?? []) {
    mine.add(day(h.date))
    if (h.partner_answer) together.add(day(h.date))
  }
  if (today?.my_answer && today?.date) {
    mine.add(day(today.date))
    if (today.partner_answered) together.add(day(today.date))
  }
  const inWeek = (set) => days.filter((d) => set.has(d)).length
  return { days, mine, together, answered: inWeek(mine), togetherCount: inWeek(together), perfect: inWeek(mine) === 7 }
}

/** Past days narrowed by a search word (question or either answer) and a filter: all | both | waiting. */
export function filterHistory(items, { query = '', filter = 'all' } = {}) {
  const q = query.trim().toLowerCase()
  return (items ?? []).filter((h) => {
    if (filter === 'both' && !h.partner_answer) return false
    if (filter === 'waiting' && h.partner_answer) return false
    if (!q) return true
    return [h.question, h.my_answer, h.partner_answer, h.category].some((t) => t && String(t).toLowerCase().includes(q))
  })
}

/** Share of the last `window` days (ending today) that you both answered, 0..1. */
export function togetherRate(history, today, window = 30, now = dayjs()) {
  const from = now.subtract(window - 1, 'day').format('YYYY-MM-DD')
  const set = new Set((history ?? []).filter((h) => h.partner_answer && day(h.date) >= from).map((h) => day(h.date)))
  if (today?.my_answer && today?.partner_answered && today?.date && day(today.date) >= from) set.add(day(today.date))
  return Math.min(1, set.size / window)
}
