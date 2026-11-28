import { describe, it, expect } from 'vitest'
import { matchesFilter, matchesCategory, matchesSearch, sortGames } from '../../src/data/gameFilters.js'

const games = [
  { id: '1', title: 'Would You Rather?', description: 'Pick a side', category: { slug: 'would-you-rather', name: 'Would You Rather' }, tags: ['funny', 'flirty-questions'], supported_modes: ['ldr', 'together'], max_players: 2, duration_minutes: 10, difficulty: 'easy', is_featured: true, sort_order: 2 },
  { id: '2', title: 'Deep Talk', description: 'Connect', category: { slug: 'deep-conversations', name: 'Deep Conversations' }, tags: ['deep', 'romantic'], supported_modes: ['ldr'], max_players: 2, duration_minutes: 25, difficulty: 'medium', is_featured: false, sort_order: 1 },
  { id: '3', title: 'Couch Trivia', description: 'Quiz', category: { slug: 'couple-trivia', name: 'Couple Trivia' }, tags: [], supported_modes: ['together'], max_players: 2, duration_minutes: 5, difficulty: 'easy', is_featured: false, sort_order: 3 },
]

describe('game library filtering', () => {
  const fav = new Set(['3'])
  it('filters by mode and tag', () => {
    expect(games.filter((g) => matchesFilter(g, 'ldr', fav)).map((g) => g.id)).toEqual(['1', '2'])
    expect(games.filter((g) => matchesFilter(g, 'together', fav)).map((g) => g.id)).toEqual(['1', '3'])
    expect(games.filter((g) => matchesFilter(g, 'multiplayer', fav)).map((g) => g.id)).toEqual(['1', '2'])
    expect(games.filter((g) => matchesFilter(g, 'funny', fav)).map((g) => g.id)).toEqual(['1'])
    expect(games.filter((g) => matchesFilter(g, 'deep', fav)).map((g) => g.id)).toEqual(['2'])
    expect(games.filter((g) => matchesFilter(g, 'favorites', fav)).map((g) => g.id)).toEqual(['3'])
    expect(games.filter((g) => matchesFilter(g, 'all', fav))).toHaveLength(3)
  })
  it('matches primary categories and secondary category tags', () => {
    expect(games.filter((g) => matchesCategory(g, 'deep-conversations')).map((g) => g.id)).toEqual(['2'])
    expect(games.filter((g) => matchesCategory(g, 'flirty-questions')).map((g) => g.id)).toEqual(['1'])
    expect(games.filter((g) => matchesCategory(g, 'all'))).toHaveLength(3)
  })
  it('searches title, description, category and tags case-insensitively', () => {
    expect(games.filter((g) => matchesSearch(g, '  RATHER ')).map((g) => g.id)).toEqual(['1'])
    expect(games.filter((g) => matchesSearch(g, 'conversations')).map((g) => g.id)).toEqual(['2'])
    expect(games.filter((g) => matchesSearch(g, 'quiz')).map((g) => g.id)).toEqual(['3'])
    expect(games.filter((g) => matchesSearch(g, 'zzz'))).toHaveLength(0)
  })
  it('sorts', () => {
    expect(sortGames(games, 'featured').map((g) => g.id)).toEqual(['1', '2', '3'])
    expect(sortGames(games, 'title').map((g) => g.id)).toEqual(['3', '2', '1'].sort((a, b) => games.find((g) => g.id === a).title.localeCompare(games.find((g) => g.id === b).title)))
    expect(sortGames(games, 'short')[0].id).toBe('3')
    expect(sortGames(games, 'long')[0].id).toBe('2')
  })
})
