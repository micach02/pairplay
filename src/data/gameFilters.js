export const FILTERS = [
  { value: 'all', label: 'All games' },
  { value: 'ldr', label: 'LDR friendly' },
  { value: 'together', label: 'Together mode' },
  { value: 'multiplayer', label: 'Multiplayer' },
  { value: 'single', label: 'Single device' },
  { value: 'romantic', label: 'Romantic' },
  { value: 'funny', label: 'Funny' },
  { value: 'deep', label: 'Deep conversations' },
  { value: 'bisaya', label: 'Bisaya & Pinoy 🌴' },
  { value: 'favorites', label: 'Favorites' },
]

export const SORTS = [
  { value: 'featured', label: 'Featured first' },
  { value: 'title', label: 'A → Z' },
  { value: 'short', label: 'Shortest first' },
  { value: 'long', label: 'Longest first' },
  { value: 'easy', label: 'Easiest first' },
]

const DIFF = { easy: 0, medium: 1, spicy: 2 }

export function matchesFilter(game, filter, favoriteSet) {
  const modes = game.supported_modes || []
  switch (filter) {
    case 'ldr':
      return modes.includes('ldr')
    case 'together':
      return modes.includes('together')
    case 'multiplayer':
      return modes.includes('ldr') && game.max_players >= 2
    case 'single':
      return modes.includes('together')
    case 'romantic':
    case 'funny':
    case 'deep':
    case 'bisaya':
    case 'naughty':
      return (game.tags || []).includes(filter)
    case 'favorites':
      return favoriteSet.has(game.id)
    default:
      return true
  }
}

export function matchesCategory(game, categorySlug) {
  if (!categorySlug || categorySlug === 'all') return true
  return game.category?.slug === categorySlug || (game.tags || []).includes(categorySlug)
}

export function matchesSearch(game, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [game.title, game.description, game.category?.name, ...(game.tags || [])].filter(Boolean).join(' ').toLowerCase().includes(q)
}

export function sortGames(games, sort) {
  const list = [...games]
  switch (sort) {
    case 'title':
      return list.sort((a, b) => a.title.localeCompare(b.title))
    case 'short':
      return list.sort((a, b) => a.duration_minutes - b.duration_minutes)
    case 'long':
      return list.sort((a, b) => b.duration_minutes - a.duration_minutes)
    case 'easy':
      return list.sort((a, b) => DIFF[a.difficulty] - DIFF[b.difficulty] || a.sort_order - b.sort_order)
    default:
      return list.sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || a.sort_order - b.sort_order)
  }
}

/** Adults-only games: flirty "Init" games, plus the Intimacy tier that is openly about sex and desire. */
export const isNaughty = (game) => (game.tags || []).includes('naughty')
/** The Intimacy tier: talks openly about sex. Always also `naughty`, so it inherits every 18+ protection. */
export const isExplicit = (game) => (game.tags || []).includes('explicit')
export const isBisaya = (game) => (game.tags || []).includes('bisaya')
