// Every real game in the database must have a clear guide, and the game-specific tips must point at real games.
import { describe, it, expect, beforeAll } from 'vitest'
import { createDb } from './harness.js'
import { GAME_TIPS } from '../../src/data/gameGuide.js'
import { guideFor, pointsLabel } from '../../src/utils/guide.js'

describe('in-game guides cover the real games', () => {
  let games

  beforeAll(async () => {
    const db = await createDb()
    games = (await db.query(`select g.slug, g.title, g.engine, g.config, g.tags, g.instructions,
        (select coalesce(max(q.points), 0) from pairplay.game_questions q where q.game_id = g.id) as max_points
      from pairplay.games g where g.is_active`)).rows
  })

  it('every playable game gets a guide with a goal, steps and a points explanation', () => {
    const playable = games.filter((g) => g.engine !== 'challenges')
    expect(playable.length).toBeGreaterThanOrEqual(25)
    for (const g of playable) {
      const guide = guideFor(g)
      expect(guide, g.slug).toBeTruthy()
      expect(guide.steps, g.slug).toHaveLength(3)
      expect(guide.goal, g.slug).toBeTruthy()
      expect(guide.scoring, g.slug).toBeTruthy()
    }
  })

  it('no guide repeats a game’s numbered rules or its adults-only warning as an extra note', () => {
    for (const g of games.filter((x) => x.engine !== 'challenges')) {
      for (const note of guideFor(g).notes) {
        expect(note, g.slug).not.toMatch(/^\d+\./)
        expect(note, g.slug).not.toMatch(/18\+ ONLY/)
      }
    }
  })

  it('scored engines explain their points on the question card', () => {
    for (const g of games.filter((x) => ['match_choice', 'trivia', 'guess_subject', 'compare_judge', 'truth_dare'].includes(x.engine))) {
      expect(pointsLabel(g.engine, Number(g.max_points)), g.slug).toBeTruthy()
    }
  })

  it('game-specific tips only name games that exist', () => {
    const slugs = new Set(games.map((g) => g.slug))
    for (const slug of Object.keys(GAME_TIPS)) expect(slugs.has(slug), slug).toBe(true)
  })
})
