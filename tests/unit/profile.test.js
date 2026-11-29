import { describe, it, expect } from 'vitest'
import { activeStatus, birthdayEvents, birthdayInfo, cleanFacts, hasProfileExtras, pickProfile, profileSteps, zodiac } from '../../src/utils/profile.js'
import { occurrencesInMonth } from '../../src/utils/calendar.js'
import { upcomingMilestones } from '../../src/utils/milestones.js'
import { profileSchema } from '../../src/utils/validation.js'
import { dayjs } from '../../src/utils/dates.js'

describe('zodiac', () => {
  it('finds the sign, including the cusp days and the year wrap', () => {
    expect(zodiac('1996-03-03').sign).toBe('Pisces')
    expect(zodiac('1996-03-20').sign).toBe('Pisces')
    expect(zodiac('1996-03-21').sign).toBe('Aries')
    expect(zodiac('1990-12-22').sign).toBe('Capricorn')
    expect(zodiac('1990-01-19').sign).toBe('Capricorn')
    expect(zodiac('1990-01-20').sign).toBe('Aquarius')
    expect(zodiac('1990-12-21').sign).toBe('Sagittarius')
    expect(zodiac(null)).toBeNull()
  })
})

describe('birthdayInfo', () => {
  const today = dayjs('2026-03-01')
  it('counts the days to the next birthday and the age being turned', () => {
    const b = birthdayInfo('1996-03-03', today)
    expect(b.left).toBe(2)
    expect(b.turning).toBe(30)
    expect(b.date.format('YYYY-MM-DD')).toBe('2026-03-03')
  })
  it('is today on the day itself, and next year once it has passed', () => {
    expect(birthdayInfo('1996-03-01', today)).toMatchObject({ left: 0, turning: 30 })
    const passed = birthdayInfo('1996-02-10', today)
    expect(passed.date.format('YYYY-MM-DD')).toBe('2027-02-10')
    expect(passed.turning).toBe(31)
  })
  it('puts a Feb 29 birthday on Feb 28 in a common year', () => {
    expect(birthdayInfo('1996-02-29', dayjs('2026-01-10')).date.format('YYYY-MM-DD')).toBe('2026-02-28')
    expect(birthdayInfo('1996-02-29', dayjs('2027-12-10')).date.format('YYYY-MM-DD')).toBe('2028-02-29')
  })
  it('is null without a birthday', () => expect(birthdayInfo(null)).toBeNull())
})

describe('moods', () => {
  const now = dayjs('2026-05-10T12:00:00Z')
  it('shows a recent mood and hides one older than a day', () => {
    expect(activeStatus({ status_emoji: '😴', status_text: 'Sleepy', status_updated_at: '2026-05-10T09:00:00Z' }, now)).toMatchObject({ emoji: '😴', text: 'Sleepy' })
    expect(activeStatus({ status_emoji: '😴', status_text: 'Sleepy', status_updated_at: '2026-05-09T11:00:00Z' }, now)).toBeNull()
  })
  it('is empty without a mood, and falls back to a thought bubble for text only', () => {
    expect(activeStatus({ status_emoji: null, status_text: null }, now)).toBeNull()
    expect(activeStatus(null, now)).toBeNull()
    expect(activeStatus({ status_text: 'Missing you', status_updated_at: '2026-05-10T11:00:00Z' }, now).emoji).toBe('💭')
  })
})

describe('profile rows', () => {
  it('pickProfile keeps only known fields and leaves out ones the database lacks', () => {
    const row = pickProfile({ id: 'a', display_name: 'A', bio: 'hi', secret_column: 'x' })
    expect(row).toEqual({ id: 'a', display_name: 'A', bio: 'hi' })
    expect(hasProfileExtras(row)).toBe(false)
    expect(hasProfileExtras({ ...row, facts: {} })).toBe(true)
  })
  it('cleanFacts drops unknown keys, blanks and non-strings, and trims', () => {
    expect(cleanFacts({ fav_food: '  Sinigang ', fav_song: '', nonsense: 'x', comfort: 4 })).toEqual({ fav_food: 'Sinigang' })
    expect(cleanFacts(undefined)).toEqual({})
  })
  it('profileSteps adds the new nudges only when the extras exist', () => {
    expect(profileSteps({ display_name: 'A' }, false).map((s) => s.key)).toEqual(['photo', 'name', 'bio'])
    const full = profileSteps({ display_name: 'A', avatar_url: 'u', preferred_name: 'a', bio: 'b', birthday: '1990-01-01', love_language: 'time', facts: { fav_food: 'x', fav_song: 'y' } }, true)
    expect(full.map((s) => s.key)).toEqual(['photo', 'name', 'bio', 'birthday', 'love', 'facts'])
    expect(full.every((s) => s.done)).toBe(true)
    expect(profileSteps({ display_name: 'A', facts: { fav_food: 'x' } }, true).find((s) => s.key === 'facts').done).toBe(false)   // needs two favorites
  })
})

describe('birthdays on the calendar', () => {
  const people = [
    { id: 'u1', name: 'Lia', birthday: '1995-03-12', you: true, to: '/profile/edit' },
    { id: 'u2', name: 'Kit', birthday: '1993-07-04', to: '/profile/partner' },
    { id: 'u3', name: 'Nobody', birthday: null },
  ]
  it('turns birthdays into yearly synthetic events, skipping people without one', () => {
    const ev = birthdayEvents(people)
    expect(ev.map((e) => e.title)).toEqual(['Your birthday 🎂', "Kit's birthday 🎂"])
    expect(ev.every((e) => e.kind === 'birthday' && e.repeats_yearly && e.synthetic)).toBe(true)
    expect(ev[1].editTo).toBe('/profile/partner')
  })
  it('shows up in the month it falls in, every year', () => {
    const ev = birthdayEvents(people)
    expect(occurrencesInMonth(ev, null, dayjs('2026-03-01')).map((o) => [o.title, o.date.format('DD')])).toEqual([['Your birthday 🎂', '12']])
    expect(occurrencesInMonth(ev, null, dayjs('2031-07-01')).map((o) => o.date.format('YYYY-MM-DD'))).toEqual(['2031-07-04'])
    expect(occurrencesInMonth(ev, null, dayjs('2026-05-01'))).toEqual([])
  })
  it('appears in the dashboard "coming up" list', () => {
    const up = upcomingMilestones({ anniversary: null, events: birthdayEvents(people), today: dayjs('2026-02-20') })
    expect(up[0]).toMatchObject({ title: 'Your birthday 🎂', icon: '🎂', left: 20 })
  })
})

describe('profileSchema', () => {
  const ok = { display_name: 'Ana' }
  it('accepts the old payload and the new optional fields', () => {
    expect(profileSchema.safeParse(ok).success).toBe(true)
    expect(profileSchema.safeParse({ ...ok, birthday: '1996-03-03', love_language: 'time', cover: 'ocean', status_emoji: '😴', status_text: 'Sleepy', facts: { fav_food: 'Adobo' } }).success).toBe(true)
    expect(profileSchema.safeParse({ ...ok, birthday: '', love_language: '', status_emoji: '', status_text: '' }).success).toBe(true)
  })
  it('rejects a future or absurd birthday, an unknown love language or cover, and long answers', () => {
    expect(profileSchema.safeParse({ ...ok, birthday: '2999-01-01' }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, birthday: '1800-01-01' }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, birthday: 'yesterday' }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, love_language: 'money' }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, cover: 'neon' }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, status_text: 'x'.repeat(81) }).success).toBe(false)
    expect(profileSchema.safeParse({ ...ok, facts: { fav_food: 'x'.repeat(81) } }).success).toBe(false)
  })
})
