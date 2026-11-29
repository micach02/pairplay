import { describe, it, expect } from 'vitest'
import { albumSummaries, filterByShelf, groupByMonth, memoryStats, onThisDay, relativeYears, sortMemories } from '../../src/pages/memories/memoryUtils.js'
import { dayjs } from '../../src/utils/dates.js'

const mem = (id, memory_date, extra = {}) => ({ id, memory_date, created_at: `${memory_date}T10:00:00Z`, url: `u-${id}`, album_id: null, is_favorite: false, ...extra })

describe('memory helpers', () => {
  const list = [
    mem('a', '2025-03-10'),
    mem('b', '2025-03-10', { created_at: '2025-03-10T18:00:00Z' }),
    mem('c', '2026-01-02', { is_favorite: true, album_id: 'trip' }),
    mem('d', '2024-11-29', { album_id: 'trip', url: null }),
    mem('e', '2026-01-30', { album_id: 'home' }),
  ]

  it('sorts newest first by date, then by upload time, and oldest first on request', () => {
    expect(sortMemories(list).map((m) => m.id)).toEqual(['e', 'c', 'b', 'a', 'd'])
    expect(sortMemories(list, 'oldest').map((m) => m.id)).toEqual(['d', 'a', 'b', 'c', 'e'])
    expect(list[0].id).toBe('a')                                           // the input is not mutated
  })

  it('groups into month sections in order, with readable labels', () => {
    const g = groupByMonth(sortMemories(list))
    expect(g.map((x) => [x.key, x.label, x.items.length])).toEqual([
      ['2026-01', 'January 2026', 2], ['2025-03', 'March 2025', 2], ['2024-11', 'November 2024', 1],
    ])
    expect(groupByMonth([])).toEqual([])
  })

  it('builds album summaries with counts and the newest usable photo as cover', () => {
    const s = albumSummaries([{ id: 'trip', name: 'Trip' }, { id: 'home', name: 'Home' }, { id: 'empty', name: 'Empty' }], list)
    expect(s.map((a) => [a.id, a.count, a.cover?.id ?? null])).toEqual([['trip', 2, 'c'], ['home', 1, 'e'], ['empty', 0, null]])
    // a photo without a URL is never chosen as the cover
    expect(albumSummaries([{ id: 'trip', name: 'Trip' }], [mem('d', '2024-11-29', { album_id: 'trip', url: null })])[0].cover).toBeNull()
  })

  it('finds photos taken on this month and day in earlier years, closest year first', () => {
    const today = dayjs('2026-03-10')
    const res = onThisDay(list, today)
    expect(res.map((m) => [m.id, m.yearsAgo])).toEqual([['a', 1], ['b', 1]])
    expect(onThisDay([mem('x', '2026-03-10')], today)).toEqual([])           // this year does not count
    expect(onThisDay([mem('y', '2023-03-10'), mem('z', '2025-03-10')], today).map((m) => m.yearsAgo)).toEqual([1, 3])
    expect(relativeYears(1)).toBe('1 year ago')
    expect(relativeYears(3)).toBe('3 years ago')
  })

  it('summarises the collection and filters by shelf', () => {
    expect(memoryStats(list, 2)).toEqual({ count: 5, favorites: 1, albums: 2, first: '2024-11-29', last: '2026-01-30' })
    expect(memoryStats([], 0)).toEqual({ count: 0, favorites: 0, albums: 0, first: null, last: null })
    expect(filterByShelf(list, 'all')).toHaveLength(5)
    expect(filterByShelf(list, 'fav').map((m) => m.id)).toEqual(['c'])
    expect(filterByShelf(list, 'trip').map((m) => m.id)).toEqual(['c', 'd'])
  })
})
