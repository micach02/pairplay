import { describe, it, expect } from 'vitest'
import { upcomingMilestones, relativeDay } from '../../src/utils/milestones.js'
import { dayjs } from '../../src/utils/dates.js'

describe('upcomingMilestones', () => {
  const today = dayjs('2025-03-10')
  it('finds the next day-count mark and the next anniversary', () => {
    // 2024-12-20 + 100 days = 2025-03-30 (20 days away); anniversary 2025-12-20 is 285 days away
    const res = upcomingMilestones({ anniversary: '2024-12-20', today, limit: 8 })
    expect(res[0]).toMatchObject({ title: '3-month monthsary', left: 10 })               // 2025-03-20
    expect(res.find((m) => m.title === '100 days together')).toMatchObject({ left: 20 })
    expect(res.find((m) => m.title === '1-year anniversary')).toMatchObject({ left: 285 })
  })
  it('includes yearly events and one-off events, soonest first', () => {
    const events = [
      { id: 'a', title: 'Her birthday', kind: 'birthday', event_date: '1995-03-12', repeats_yearly: true },
      { id: 'b', title: 'Concert', kind: 'special', event_date: '2025-03-11', repeats_yearly: false },
      { id: 'c', title: 'Old news', kind: 'custom', event_date: '2020-01-01', repeats_yearly: false },
    ]
    const res = upcomingMilestones({ events, today })
    expect(res.map((m) => m.title)).toEqual(['Concert', 'Her birthday'])
    expect(res[0].left).toBe(1)
  })
  it('handles no data and relative labels', () => {
    expect(upcomingMilestones({ today })).toEqual([])
    expect(relativeDay(0)).toBe('Today')
    expect(relativeDay(1)).toBe('Tomorrow')
    expect(relativeDay(9)).toBe('In 9 days')
  })
})
