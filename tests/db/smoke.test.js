import { describe, it, expect, beforeAll } from 'vitest'
import { createDb } from './harness.js'

describe('migrations + seed', () => {
  let db
  beforeAll(async () => {
    db = await createDb()
  })

  it('applies every migration and the seed', async () => {
    const r = await db.query(`select (select count(*) from pairplay.games) g, (select count(*) from pairplay.game_categories) c`)
    expect(Number(r.rows[0].g)).toBe(10)
    expect(Number(r.rows[0].c)).toBe(14)
  })

  it('meets the minimum seed content requirements', async () => {
    const r = await db.query(`
      select g.slug, count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
      where q.couple_id is null group by g.slug`)
    const n = Object.fromEntries(r.rows.map((x) => [x.slug, x.n]))
    expect(n['would-you-rather']).toBeGreaterThanOrEqual(30)
    expect(n['deep-talk']).toBeGreaterThanOrEqual(30)
    expect(n['who-knows-who-better']).toBeGreaterThanOrEqual(30)
    expect(n['truth-or-dare']).toBeGreaterThanOrEqual(20)
    expect(n['memory-lane']).toBeGreaterThanOrEqual(20)
    expect(n['couple-trivia']).toBeGreaterThanOrEqual(20)
    expect(n['this-or-that']).toBeGreaterThanOrEqual(20)
    const ch = await db.query(`select count(*)::int n from pairplay.challenges where couple_id is null`)
    expect(ch.rows[0].n).toBeGreaterThanOrEqual(20)
  })

  it('every trivia question has exactly one correct key', async () => {
    const r = await db.query(`
      select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
      left join pairplay.game_question_keys k on k.question_id = q.id
      where g.slug = 'couple-trivia' and k.correct_option_id is null`)
    expect(r.rows[0].n).toBe(0)
  })
})
