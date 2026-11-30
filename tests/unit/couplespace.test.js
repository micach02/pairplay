import { describe, it, expect } from 'vitest'
import { formatBreakdown, journey, progressToNext, togetherBreakdown } from '../../src/utils/journey.js'
import { DATE_IDEAS, IDEA_FILTERS, ideaOfTheDay, ideasFor } from '../../src/data/dateIdeas.js'
import { shareLinks } from '../../src/utils/share.js'
import { coupleSchema } from '../../src/utils/validation.js'
import { dayjs } from '../../src/utils/dates.js'

describe('togetherBreakdown', () => {
  it('splits the time into years, months and days, with totals', () => {
    const b = togetherBreakdown('2024-01-15', dayjs('2025-03-20'))
    expect(b).toMatchObject({ years: 1, months: 2, days: 5, totalDays: 430, weeks: 61, hours: 430 * 24 })
    expect(formatBreakdown(b)).toBe('1 year, 2 months, 5 days')
  })
  it('skips zero parts, uses singular words, and calls the first day "Day one"', () => {
    expect(formatBreakdown(togetherBreakdown('2025-01-01', dayjs('2025-02-01')))).toBe('1 month')
    expect(formatBreakdown(togetherBreakdown('2025-01-01', dayjs('2025-01-02')))).toBe('1 day')
    expect(formatBreakdown(togetherBreakdown('2025-01-01', dayjs('2025-01-01')))).toBe('Day one')
    expect(formatBreakdown(togetherBreakdown('2020-06-10', dayjs('2025-06-10')))).toBe('5 years')
  })
  it('handles the end of a short month without going negative', () => {
    const b = togetherBreakdown('2025-01-31', dayjs('2025-03-01'))
    expect(b.months).toBeGreaterThanOrEqual(1)
    expect(b.days).toBeGreaterThanOrEqual(0)
  })
  it('is null without an anniversary or before it', () => {
    expect(togetherBreakdown(null)).toBeNull()
    expect(togetherBreakdown('2030-01-01', dayjs('2026-01-01'))).toBeNull()
    expect(formatBreakdown(null)).toBe('')
  })
})

describe('journey', () => {
  const today = dayjs('2026-05-10')
  it('lists what was reached and what is next, in order', () => {
    const { past, upcoming } = journey('2025-11-10', { today })
    expect(past.map((i) => i.title)).toEqual(['100 days together', '4-month monthsary', '5-month monthsary'])      // the last three reached
    expect(past.every((i) => i.left < 0)).toBe(true)
    expect(upcoming[0]).toMatchObject({ title: '6-month monthsary', left: 0 })              // the monthsary is today
    expect(upcoming.every((i, n, a) => n === 0 || a[n - 1].date.valueOf() <= i.date.valueOf())).toBe(true)
    expect(upcoming.length).toBe(4)
  })
  it('includes 100-day marks and the anniversary', () => {
    const { upcoming } = journey('2025-11-10', { today, next: 12 })
    expect(upcoming.some((i) => i.title === '200 days together')).toBe(true)
    expect(upcoming.some((i) => i.title === '1-year anniversary' && i.kind === 'anniversary')).toBe(true)
  })
  it('does not repeat "365 days" next to the 1-year anniversary', () => {
    const { upcoming } = journey('2025-11-10', { today, next: 20 })
    expect(upcoming.map((i) => i.title)).not.toContain('365 days together')
  })
  it('is empty without an anniversary', () => {
    expect(journey(null)).toEqual({ past: [], upcoming: [] })
  })
})

describe('progressToNext', () => {
  it('moves from 0 to 1 between monthsaries', () => {
    expect(progressToNext('2026-01-10', 'monthsary', dayjs('2026-03-10'))).toBe(0)
    const half = progressToNext('2026-01-10', 'monthsary', dayjs('2026-03-25'))
    expect(half).toBeGreaterThan(0.4)
    expect(half).toBeLessThan(0.6)
  })
  it('tracks the year for anniversaries and is 0 before the start / without a date', () => {
    expect(progressToNext('2025-06-01', 'anniversary', dayjs('2025-12-01'))).toBeGreaterThan(0.4)
    expect(progressToNext('2030-01-01', 'monthsary', dayjs('2026-01-01'))).toBe(0)
    expect(progressToNext(null, 'monthsary')).toBeNull()
  })
})

describe('date ideas', () => {
  it('every idea is complete and the ids are unique', () => {
    expect(new Set(DATE_IDEAS.map((i) => i.id)).size).toBe(DATE_IDEAS.length)
    for (const i of DATE_IDEAS) {
      expect(i.title.length).toBeGreaterThan(3)
      expect(i.title.length).toBeLessThanOrEqual(120)               // fits a bucket list item
      expect(i.blurb.length).toBeGreaterThan(20)
      expect(['together', 'ldr']).toContain(i.mode)
      expect(i.emoji).toBeTruthy()
    }
  })
  it('titles are unique ignoring case (they become bucket list items)', () => {
    expect(new Set(DATE_IDEAS.map((i) => i.title.toLowerCase())).size).toBe(DATE_IDEAS.length)
  })
  it('every filter has ideas, and filters narrow correctly', () => {
    for (const f of IDEA_FILTERS) expect(ideasFor(f.key).length).toBeGreaterThanOrEqual(5)
    expect(ideasFor('ldr').every((i) => i.mode === 'ldr')).toBe(true)
    expect(ideasFor('free').every((i) => i.free)).toBe(true)
  })
  it('the idea of the day is the same for both partners, changes daily, and shifts on demand', () => {
    expect(ideaOfTheDay('2026-05-10')).toBe(ideaOfTheDay('2026-05-10'))
    expect(ideaOfTheDay('2026-05-10')).not.toBe(ideaOfTheDay('2026-05-11'))
    expect(ideaOfTheDay('2026-05-10', 'all', 1)).toBe(ideaOfTheDay('2026-05-11'))
    expect(ideaOfTheDay('2026-05-10', 'ldr').mode).toBe('ldr')
    expect(ideaOfTheDay('2026-05-10', 'all', -3)).toBeTruthy()          // negative shifts still land in the list
  })
})

describe('invitation share links', () => {
  const links = shareLinks('https://x.test/join/ABCD2345', 'Ana invited you 💜')
  it('offers the common apps with the message already typed', () => {
    expect(links.map((l) => l.key)).toEqual(['whatsapp', 'viber', 'telegram', 'sms', 'email'])
    for (const l of links) expect(decodeURIComponent(l.href)).toContain('https://x.test/join/ABCD2345')
    expect(decodeURIComponent(links[0].href)).toContain('Ana invited you 💜')
  })
  it('encodes the link so nothing leaks into the URL structure', () => {
    const odd = shareLinks('https://x.test/join/A&B=C?d', 'hi there')
    expect(odd[0].href).not.toContain('&B=C')
  })
})

describe('coupleSchema', () => {
  it('accepts the old payload and the new motto and cover', () => {
    expect(coupleSchema.safeParse({ name: 'Ana & Ben' }).success).toBe(true)
    expect(coupleSchema.safeParse({ name: 'Ana & Ben', anniversary: '2024-01-01', motto: 'Two hearts', cover: 'ocean' }).success).toBe(true)
    expect(coupleSchema.safeParse({ name: 'Ana & Ben', motto: '' }).success).toBe(true)
  })
  it('refuses a long motto or an unknown cover, and keeps the new fields (zod strips unknown keys)', () => {
    expect(coupleSchema.safeParse({ name: 'x', motto: 'x'.repeat(121) }).success).toBe(false)
    expect(coupleSchema.safeParse({ name: 'x', cover: 'neon' }).success).toBe(false)
    expect(coupleSchema.parse({ name: 'x', motto: 'hi', cover: 'rose' })).toMatchObject({ motto: 'hi', cover: 'rose' })
  })
})
