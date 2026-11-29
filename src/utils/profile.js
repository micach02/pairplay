import { dayjs, daysUntil } from '@/utils/dates'
import { FACT_KEYS, MOOD_TTL_HOURS } from '@/data/profile'

/** Only these fields are ever read from a profile row. */
const FIELDS = ['id', 'display_name', 'preferred_name', 'avatar_url', 'bio', 'role', 'created_at',
  'birthday', 'love_language', 'status_emoji', 'status_text', 'status_updated_at', 'cover', 'facts']

/** Whitelist a profile row (own `select *` or an embedded partner row). Fields that the database does not have yet stay undefined. */
export function pickProfile(row) {
  if (!row) return row
  return Object.fromEntries(FIELDS.filter((k) => k in row).map((k) => [k, row[k]]))
}

/** The extras (birthday, mood, cover, facts…) need migration 12; without it the profile row simply lacks `facts`. */
export const hasProfileExtras = (profile) => Boolean(profile) && 'facts' in profile

const SIGNS = [
  ['Capricorn', '♑', 1, 19], ['Aquarius', '♒', 2, 18], ['Pisces', '♓', 3, 20], ['Aries', '♈', 4, 19],
  ['Taurus', '♉', 5, 20], ['Gemini', '♊', 6, 20], ['Cancer', '♋', 7, 22], ['Leo', '♌', 8, 22],
  ['Virgo', '♍', 9, 22], ['Libra', '♎', 10, 22], ['Scorpio', '♏', 11, 21], ['Sagittarius', '♐', 12, 21],
]
/** Western zodiac sign for a 'YYYY-MM-DD' birthday. */
export function zodiac(birthday) {
  if (!birthday) return null
  const d = dayjs(birthday)
  if (!d.isValid()) return null
  const m = d.month() + 1
  const day = d.date()
  const [sign, emoji] = SIGNS.find(([, , month, last]) => m === month && day <= last) ?? SIGNS[(m % 12)]
  return { sign, emoji }
}

/** Next birthday (today counts) with the age being turned. Feb 29 birthdays fall on Feb 28 in non-leap years. */
export function birthdayInfo(birthday, today = dayjs()) {
  if (!birthday) return null
  const born = dayjs(birthday).startOf('day')
  if (!born.isValid()) return null
  const t = today.startOf('day')
  const on = (year) => {
    const lastDay = dayjs(`${year}-${String(born.month() + 1).padStart(2, '0')}-01`).daysInMonth()
    return dayjs(`${year}-${String(born.month() + 1).padStart(2, '0')}-${String(Math.min(born.date(), lastDay)).padStart(2, '0')}`)
  }
  let next = on(t.year())
  if (next.isBefore(t)) next = on(t.year() + 1)
  return { date: next, left: daysUntil(next, t), turning: next.year() - born.year() }
}

/** "In 12 days" style text for a number of days away. */
export const inDays = (left) => (left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`)

/** The current mood (emoji + text) if it was set within the last 24 hours, else null. */
export function activeStatus(profile, now = dayjs()) {
  if (!profile || (!profile.status_emoji && !profile.status_text)) return null
  const at = profile.status_updated_at ? dayjs(profile.status_updated_at) : null
  if (at && now.diff(at, 'hour', true) >= MOOD_TTL_HOURS) return null
  return { emoji: profile.status_emoji || '💭', text: profile.status_text || '', at }
}

/** Facts that actually have an answer, in display order. */
export const filledFacts = (facts, fields) => fields.filter((f) => facts?.[f.key]?.trim?.()).map((f) => ({ ...f, value: facts[f.key].trim() }))
export const cleanFacts = (facts) =>
  Object.fromEntries(Object.entries(facts ?? {}).filter(([k, v]) => FACT_KEYS.includes(k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.trim()]))

/** Checklist behind the "Make it yours" card. `extras` = whether the database has the migration-12 columns. */
export function profileSteps(profile, extras = hasProfileExtras(profile)) {
  const base = [
    { key: 'photo', label: 'Add a photo', done: Boolean(profile?.avatar_url), field: 'photo' },
    { key: 'name', label: 'Choose what your partner calls you', done: Boolean(profile?.preferred_name?.trim()), field: 'preferred_name' },
    { key: 'bio', label: 'Write a short bio', done: Boolean(profile?.bio?.trim()), field: 'bio' },
  ]
  if (!extras) return base
  return [
    ...base,
    { key: 'birthday', label: 'Add your birthday', done: Boolean(profile?.birthday), field: 'birthday' },
    { key: 'love', label: 'Pick your love language', done: Boolean(profile?.love_language), field: 'love_language' },
    { key: 'facts', label: 'Share a few favorites', done: Object.keys(cleanFacts(profile?.facts)).length >= 2, field: 'fav_food' },
  ]
}

/**
 * Birthdays as calendar events (synthetic, never stored). Each repeats yearly.
 * `people` = [{ id, name, birthday, you, to }]; `to` is where "Edit" goes.
 */
export function birthdayEvents(people) {
  return people
    .filter((p) => p?.birthday)
    .map((p) => ({
      id: `birthday-${p.id}`,
      title: p.you ? 'Your birthday 🎂' : `${p.name}'s birthday 🎂`,
      short: p.you ? 'Your birthday' : `${p.name}'s birthday`,
      kind: 'birthday',
      event_date: p.birthday,
      repeats_yearly: true,
      synthetic: true,
      editTo: p.to,
    }))
}
