import { describe, it, expect } from 'vitest'
import { occurrencesInMonth, monthGrid, nextMonthsary, nextAnniversary, occasionInMonth } from '../../src/utils/calendar.js'
import { dayjs } from '../../src/utils/dates.js'

describe('calendar', () => {
  const events = [
    { id: '1', title: 'Birthday', kind: 'birthday', event_date: '1995-03-12', repeats_yearly: true },
    { id: '2', title: 'Trip', kind: 'special', event_date: '2025-03-20', repeats_yearly: false },
    { id: '3', title: 'Trip (next year)', kind: 'special', event_date: '2026-03-20', repeats_yearly: false },
    { id: '4', title: 'Leap day', kind: 'custom', event_date: '2024-02-29', repeats_yearly: true },
    { id: '5', title: 'Future yearly', kind: 'custom', event_date: '2030-03-05', repeats_yearly: true },
  ]
  it('places yearly and one-off events in the viewed month', () => {
    const res = occurrencesInMonth(events, '2020-03-05', dayjs('2025-03-15'))
    expect(res.map((r) => [r.title, r.date.format('DD')])).toEqual([
      ['Our anniversary 💍', '05'], ['Birthday', '12'], ['Trip', '20'],
    ])
  })
  it('handles leap days in common years and ignores yearly events before they start', () => {
    const feb = occurrencesInMonth(events, null, dayjs('2025-02-10'))
    expect(feb.map((r) => [r.title, r.date.format('YYYY-MM-DD')])).toEqual([['Leap day', '2025-02-28']])
    const early = occurrencesInMonth(events, null, dayjs('2025-03-01'))
    expect(early.some((r) => r.title === 'Future yearly')).toBe(false)
  })
  it('builds a 6-week grid starting on Sunday', () => {
    const g = monthGrid(dayjs('2025-03-15'))
    expect(g).toHaveLength(42)
    expect(g[0].day()).toBe(0)
    expect(g.some((d) => d.format('YYYY-MM-DD') === '2025-03-01')).toBe(true)
  })

  describe('monthsary', () => {
    it('appears on the anniversary day every month and is labelled by months', () => {
      const res = occurrencesInMonth([], '2025-01-14', dayjs('2025-04-02'))
      expect(res).toHaveLength(1)
      expect(res[0]).toMatchObject({ kind: 'monthsary', title: 'Our 3-month monthsary 💞', n: 3, synthetic: true, short: '3-month' })
      expect(res[0].date.format('YYYY-MM-DD')).toBe('2025-04-14')
    })
    it('the 12th month is the anniversary, not a monthsary', () => {
      const res = occurrencesInMonth([], '2024-04-14', dayjs('2025-04-02'))
      expect(res.map((r) => [r.kind, r.title])).toEqual([['anniversary', 'Our anniversary 💍']])
    })
    it('clamps to the last day of short months (Jan 31 -> Feb 28, leap year -> Feb 29)', () => {
      expect(occurrencesInMonth([], '2025-01-31', dayjs('2025-02-10'))[0].date.format('YYYY-MM-DD')).toBe('2025-02-28')
      expect(occurrencesInMonth([], '2023-12-31', dayjs('2024-02-10'))[0].date.format('YYYY-MM-DD')).toBe('2024-02-29')
    })
    it('shows nothing before the anniversary month, and the day itself in its own month', () => {
      expect(occurrencesInMonth([], '2025-06-10', dayjs('2025-05-10'))).toEqual([])
      const same = occurrencesInMonth([], '2025-06-10', dayjs('2025-06-20'))
      expect(same.map((r) => [r.kind, r.date.format('DD')])).toEqual([['anniversary', '10']])
    })
    it('occasionInMonth counts years for anniversaries', () => {
      expect(occasionInMonth('2022-04-14', dayjs('2025-04-01'))).toMatchObject({ kind: 'anniversary', n: 3 })
      expect(occasionInMonth(null, dayjs('2025-04-01'))).toBeNull()
    })
    it('nextMonthsary skips anniversaries and past days, nextAnniversary counts years', () => {
      // anniversary 2024-04-14; today 2025-03-20 -> month 11 is 2025-03-14 (past), month 12 is the anniversary, so the next monthsary is month 13
      const nm = nextMonthsary('2024-04-14', dayjs('2025-03-20'))
      expect(nm).toMatchObject({ n: 13 })
      expect(nm.date.format('YYYY-MM-DD')).toBe('2025-05-14')
      expect(nextMonthsary('2025-01-14', dayjs('2025-04-14')).left).toBe(0)           // today counts
      expect(nextMonthsary(null)).toBeNull()
      const na = nextAnniversary('2024-04-14', dayjs('2025-03-20'))
      expect(na).toMatchObject({ years: 1, left: 25 })
    })
  })
})
