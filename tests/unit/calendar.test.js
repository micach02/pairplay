import { describe, it, expect } from 'vitest'
import { occurrencesInMonth, monthGrid } from '../../src/utils/calendar.js'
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
})
