import { dayjs } from '@/utils/dates'

/** Newest first by default. `memory_date` is a YYYY-MM-DD string, `created_at` an ISO timestamp, so string compare is correct. */
export function sortMemories(list, order = 'newest') {
  const dir = order === 'oldest' ? 1 : -1
  return [...list].sort((a, b) => dir * (a.memory_date.localeCompare(b.memory_date) || a.created_at.localeCompare(b.created_at)))
}

/** Splits an (already sorted) list into month sections, keeping the order: [{ key: '2026-11', label: 'November 2026', items }] */
export function groupByMonth(list) {
  const groups = []
  const byKey = new Map()
  for (const m of list) {
    const key = m.memory_date.slice(0, 7)
    let g = byKey.get(key)
    if (!g) {
      g = { key, label: dayjs(`${key}-01`).format('MMMM YYYY'), items: [] }
      byKey.set(key, g)
      groups.push(g)
    }
    g.items.push(m)
  }
  return groups
}

/** Albums with a photo count and a cover (the newest photo in the album that has a usable URL). */
export function albumSummaries(albums, memories) {
  const newestFirst = sortMemories(memories, 'newest')
  return albums.map((a) => {
    const items = newestFirst.filter((m) => m.album_id === a.id)
    return { ...a, count: items.length, cover: items.find((m) => m.url) ?? null }
  })
}

/** Photos taken on today's month and day in an earlier year, closest year first. */
export function onThisDay(memories, today = dayjs()) {
  const md = today.format('MM-DD')
  return memories
    .filter((m) => m.memory_date.slice(5) === md && Number(m.memory_date.slice(0, 4)) < today.year())
    .map((m) => ({ ...m, yearsAgo: today.year() - Number(m.memory_date.slice(0, 4)) }))
    .sort((a, b) => a.yearsAgo - b.yearsAgo)
}

export function memoryStats(memories, albumCount = 0) {
  if (!memories.length) return { count: 0, favorites: 0, albums: albumCount, first: null, last: null }
  const dates = memories.map((m) => m.memory_date).sort()
  return {
    count: memories.length,
    favorites: memories.filter((m) => m.is_favorite).length,
    albums: albumCount,
    first: dates[0],
    last: dates[dates.length - 1],
  }
}

/** Filters a sorted list for the selected shelf: 'all' | 'fav' | <album id>. */
export function filterByShelf(list, shelf) {
  if (shelf === 'all') return list
  if (shelf === 'fav') return list.filter((m) => m.is_favorite)
  return list.filter((m) => m.album_id === shelf)
}

export const relativeYears = (n) => (n === 1 ? '1 year ago' : `${n} years ago`)
