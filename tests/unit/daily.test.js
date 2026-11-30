import { describe, it, expect } from 'vitest'
import { filterHistory, timeToNextQuestion, togetherRate, utcToday, weekSummary } from '../../src/utils/daily.js'
import { FOLLOW_UPS, followUpFor, noteAbout } from '../../src/data/dailyFollowUps.js'
import { dayjs } from '../../src/utils/dates.js'

describe('timeToNextQuestion', () => {
  it('counts down to midnight UTC in hours and minutes', () => {
    expect(timeToNextQuestion(new Date('2026-05-10T18:48:00Z'))).toMatchObject({ hours: 5, minutes: 12, label: '5h 12m' })
    expect(timeToNextQuestion(new Date('2026-05-10T00:00:00Z')).label).toBe('24h 00m')
  })
  it('switches to minutes in the last hour and never shows zero', () => {
    expect(timeToNextQuestion(new Date('2026-05-10T23:18:00Z')).label).toBe('42m')
    expect(timeToNextQuestion(new Date('2026-05-10T23:59:59Z')).label).toBe('1m')
  })
  it('crosses a month end', () => {
    expect(timeToNextQuestion(new Date('2026-01-31T22:00:00Z')).label).toBe('2h 00m')
  })
})

describe('utcToday', () => {
  it('is the date the server uses, not the local one', () => {
    expect(utcToday(new Date('2026-05-10T23:30:00Z'))).toBe('2026-05-10')
    expect(utcToday(new Date('2026-05-11T00:00:01Z'))).toBe('2026-05-11')
  })
})

describe('weekSummary', () => {
  const now = dayjs('2026-05-10')
  const day = (n) => now.subtract(n, 'day').format('YYYY-MM-DD')
  it('lists seven days ending today, and marks answered and together days', () => {
    const w = weekSummary([{ date: day(1), partner_answer: 'x' }, { date: day(2), partner_answer: null }], null, now)
    expect(w.days).toHaveLength(7)
    expect(w.days.at(-1)).toBe('2026-05-10')
    expect(w.answered).toBe(2)
    expect(w.togetherCount).toBe(1)
    expect(w.perfect).toBe(false)
  })
  it("counts today's answer before the history has reloaded", () => {
    const w = weekSummary([], { date: day(0), my_answer: 'a', partner_answered: true }, now)
    expect(w).toMatchObject({ answered: 1, togetherCount: 1 })
    expect(weekSummary([], { date: day(0), my_answer: 'a', partner_answered: false }, now)).toMatchObject({ answered: 1, togetherCount: 0 })
  })
  it('ignores answers older than a week and detects a perfect week', () => {
    const h = [0, 1, 2, 3, 4, 5, 6, 9].map((n) => ({ date: day(n), partner_answer: 'x' }))
    const w = weekSummary(h, null, now)
    expect(w.answered).toBe(7)
    expect(w.perfect).toBe(true)
  })
  it('copes with ISO timestamps for dates', () => {
    expect(weekSummary([{ date: `${day(1)}T00:00:00+00:00`, partner_answer: 'x' }], null, now).answered).toBe(1)
  })
})

describe('filterHistory', () => {
  const items = [
    { date: '2026-05-01', question: 'Favorite sunset?', my_answer: 'the sea', partner_answer: 'a hill', category: 'Dreams' },
    { date: '2026-05-02', question: 'Best meal?', my_answer: 'sinigang', partner_answer: null, category: 'Food' },
    { date: '2026-05-03', question: 'A fear?', my_answer: 'heights', partner_answer: 'spiders', category: null },
  ]
  it('searches the question, both answers and the category, ignoring case', () => {
    expect(filterHistory(items, { query: 'SUNSET' }).map((h) => h.date)).toEqual(['2026-05-01'])
    expect(filterHistory(items, { query: 'spiders' }).map((h) => h.date)).toEqual(['2026-05-03'])
    expect(filterHistory(items, { query: 'food' }).map((h) => h.date)).toEqual(['2026-05-02'])
    expect(filterHistory(items, { query: 'nothing like this' })).toEqual([])
  })
  it('filters by who answered', () => {
    expect(filterHistory(items, { filter: 'both' })).toHaveLength(2)
    expect(filterHistory(items, { filter: 'waiting' }).map((h) => h.date)).toEqual(['2026-05-02'])
    expect(filterHistory(items, { filter: 'both', query: 'sea' }).map((h) => h.date)).toEqual(['2026-05-01'])
  })
  it('handles an empty or missing list', () => {
    expect(filterHistory(undefined)).toEqual([])
    expect(filterHistory([], { query: 'x' })).toEqual([])
  })
})

describe('togetherRate', () => {
  const now = dayjs('2026-05-30')
  it('is the share of the last 30 days you both answered', () => {
    const h = Array.from({ length: 15 }, (_, i) => ({ date: now.subtract(i + 1, 'day').format('YYYY-MM-DD'), partner_answer: 'x' }))
    expect(togetherRate(h, null, 30, now)).toBeCloseTo(0.5)
  })
  it("includes today's revealed pair, skips solo days and older days, and never exceeds 1", () => {
    expect(togetherRate([], { date: '2026-05-30', my_answer: 'a', partner_answered: true }, 30, now)).toBeCloseTo(1 / 30)
    expect(togetherRate([{ date: '2026-05-29', partner_answer: null }], null, 30, now)).toBe(0)
    expect(togetherRate([{ date: '2026-03-01', partner_answer: 'x' }], null, 30, now)).toBe(0)
    expect(togetherRate(undefined, null, 30, now)).toBe(0)
  })
})

describe('follow-ups', () => {
  it('there are plenty, all short, none repeated', () => {
    expect(FOLLOW_UPS.length).toBeGreaterThanOrEqual(10)
    expect(new Set(FOLLOW_UPS).size).toBe(FOLLOW_UPS.length)
    for (const f of FOLLOW_UPS) expect(f.length).toBeLessThan(120)
  })
  it('is the same for both partners on a day, changes daily and handles timestamps', () => {
    expect(followUpFor('2026-05-10')).toBe(followUpFor('2026-05-10'))
    expect(followUpFor('2026-05-10')).not.toBe(followUpFor('2026-05-11'))
    expect(followUpFor('2026-05-10T00:00:00+00:00')).toBe(followUpFor('2026-05-10'))
  })
  it('builds a note starter that quotes the question and ends ready to type', () => {
    const t = noteAbout('Favorite sunset?', 'What made you answer it that way?')
    expect(t.startsWith("About today's question (\"Favorite sunset?\")")).toBe(true)
    expect(t.endsWith(' ')).toBe(true)
    expect(t.length).toBeLessThan(5000)
  })
})
