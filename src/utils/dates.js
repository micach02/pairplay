import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import calendar from 'dayjs/plugin/calendar'
import utc from 'dayjs/plugin/utc'

dayjs.extend(relativeTime)
dayjs.extend(calendar)
dayjs.extend(utc)

export { dayjs }
export const timeAgo = (d) => (d ? dayjs(d).fromNow() : '')
export const formatDate = (d, fmt = 'MMM D, YYYY') => (d ? dayjs(d).format(fmt) : '')
export const formatTime = (d) => (d ? dayjs(d).format('h:mm A') : '')
export const isoDate = (d = new Date()) => dayjs(d).format('YYYY-MM-DD')

/** Next occurrence (today or later) of a possibly yearly-repeating event date. */
export function nextOccurrence(dateStr, repeatsYearly, today = dayjs()) {
  const base = dayjs(dateStr)
  const t = today.startOf('day')
  if (!repeatsYearly || !base.isBefore(t)) return base
  let cand = base.year(t.year())
  if (cand.isBefore(t)) cand = cand.add(1, 'year')
  return cand
}

export const daysUntil = (date, today = dayjs()) => dayjs(date).startOf('day').diff(today.startOf('day'), 'day')

/** Time-of-day greeting */
export function greeting(date = new Date()) {
  return { 'greet.late': 'Still up', 'greet.morning': 'Good morning', 'greet.afternoon': 'Good afternoon', 'greet.evening': 'Good evening' }[greetingKey(date)]
}

/** Translation key for the time-of-day greeting (11:00-13:59 is "udto" in Bisaya). */
export function greetingKey(date = new Date()) {
  const h = date.getHours()
  if (h < 5) return 'greet.late'
  if (h < 11) return 'greet.morning'
  if (h < 14) return 'greet.noon'
  if (h < 18) return 'greet.afternoon'
  return 'greet.evening'
}

/** Days since a date */
export const daysTogether = (since, today = dayjs()) => (since ? today.startOf('day').diff(dayjs(since).startOf('day'), 'day') : null)
