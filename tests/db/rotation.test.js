import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

const migration17 = () => fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000017_more_content_and_rotation.sql'), 'utf8')
const DAY0 = '2031-01-01'                                                   // a fixed date far from "today"

describe('daily question rotation (migration 17)', () => {
  let db, alice, bob, pool

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    await pairUsers(alice, bob)
    pool = (await db.query(`select count(*)::int n from pairplay.daily_questions where is_active and scheduled_for is null`)).rows[0].n
  })

  const week = (days) => db.query(`select pairplay_private.daily_question_id(d::date) as id from generate_series($1::date, $1::date + $2::int - 1, interval '1 day') d`, [DAY0, days]).then((r) => r.rows.map((x) => x.id))

  it('has enough questions for a full year without a repeat', () => {
    expect(pool).toBeGreaterThanOrEqual(365)
  })

  it('shows every question exactly once before any comes round again', async () => {
    const ids = await week(pool)
    expect(ids).toHaveLength(pool)
    expect(new Set(ids).size).toBe(pool)
  })

  it('then starts the same walk again, and never shows the same question two days running', async () => {
    const ids = await week(pool * 2 + 5)
    expect(ids.slice(pool, pool * 2)).toEqual(ids.slice(0, pool))
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1])
  })

  it('a question that has been answered stays the day\'s question, even if questions are added or retired', async () => {
    const q0 = (await alice.rpc('get_daily_state')).question.id
    await alice.rpc('submit_daily_response', { p_answer: 'settled' })
    await db.query(`insert into pairplay.daily_questions (question, category) select 'Extra question number ' || g || ' for the day?', 'fun' from generate_series(1, 60) g`)
    await db.query(`update pairplay.daily_questions set is_active = false where id <> $1 and category = 'pinoy'`, [q0])
    expect((await bob.rpc('get_daily_state')).question.id).toBe(q0)
    expect((await alice.rpc('get_daily_state')).question.id).toBe(q0)
    await bob.rpc('submit_daily_response', { p_answer: 'me too' })
    expect((await bob.rpc('get_daily_history', { p_limit: 5 }))[0]).toMatchObject({ my_answer: 'me too', partner_answer: 'settled' })
  })

  it('an admin can still pin a question to a date, and an empty pool gives no question', async () => {
    await db.query(`insert into pairplay.daily_questions (question, scheduled_for) values ('Pinned for the new year?', $1)`, [DAY0])
    expect((await db.query(`select q.question from pairplay.daily_questions q where q.id = pairplay_private.daily_question_id($1::date)`, [DAY0])).rows[0].question).toBe('Pinned for the new year?')
    await db.query(`update pairplay.daily_questions set is_active = false where scheduled_for is null`)
    expect((await db.query(`select pairplay_private.daily_question_id($1::date) as id`, ['2031-03-03'])).rows[0].id).toBeNull()
  })
})

describe('challenge rotation (migration 17)', () => {
  let db, alice, bob, couple

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    couple = await pairUsers(alice, bob)
  })

  const featured = (kind, date) => db.query(`select featured_id from pairplay_private.featured_challenge_ids($1, $2, $3::date)`, [couple, kind, date]).then((r) => r.rows.map((x) => x.featured_id).sort())
  const poolSize = (kind) => db.query(`select count(*)::int n from pairplay.challenges where kind = $1 and couple_id is null and is_active`, [kind]).then((r) => r.rows[0].n)
  const addDays = (date, n) => db.query(`select to_char($1::date + $2::int, 'YYYY-MM-DD') d`, [date, n]).then((r) => r.rows[0].d)

  it('shows one daily challenge a day, every one of them before any repeats', async () => {
    const n = await poolSize('daily')
    expect(n).toBeGreaterThanOrEqual(90)
    const seen = []
    for (let i = 0; i < n; i++) {
      const f = await featured('daily', await addDays(DAY0, i))
      expect(f).toHaveLength(1)
      seen.push(f[0])
    }
    expect(new Set(seen).size).toBe(n)
    expect(await featured('daily', await addDays(DAY0, n))).toEqual([seen[0]])                  // only now does it come round again
  })

  it('shows one weekly challenge a week, in step with the ISO week the completion keys use', async () => {
    const n = await poolSize('weekly')
    expect(n).toBeGreaterThanOrEqual(52)
    expect((await db.query(`select extract(isodow from $1::date)::int d`, ['2031-01-06'])).rows[0].d).toBe(1)     // a Monday
    const weeks = []
    for (let w = 0; w < n; w++) {
      const monday = await addDays('2031-01-06', w * 7)
      const first = await featured('weekly', monday)
      expect(first).toHaveLength(1)
      for (const k of [1, 3, 6]) expect(await featured('weekly', await addDays(monday, k))).toEqual(first)     // Tuesday, Thursday, Sunday: same week, same challenge
      weeks.push(first[0])
    }
    expect(new Set(weeks).size).toBe(n)                                                                        // a different one every week for a year
    // the pick changes exactly when the period key does
    let prev = null
    for (let d = 0; d < 30; d++) {
      const date = await addDays('2031-01-03', d)
      const key = (await db.query(`select pairplay_private.challenge_period_key('weekly', $1::date) k`, [date])).rows[0].k
      const f = (await featured('weekly', date))[0]
      if (prev) expect(f === prev.f).toBe(key === prev.key)
      prev = { f, key }
    }
  })

  it('shows six monthsary challenges a month, walking the whole pool before any come round again', async () => {
    const n = await poolSize('monthsary')
    expect(n).toBeGreaterThanOrEqual(24)
    const months = []
    for (let m = 0; m < n / 6; m++) {
      const f = await featured('monthsary', `${2031 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-15`)
      expect(f).toHaveLength(6)
      months.push(f)
    }
    expect(new Set(months.flat()).size).toBe(n)                                                                // no overlap between consecutive months
    expect(await featured('monthsary', `2031-${String(((n / 6) % 12) + 1).padStart(2, '0')}-15`)).toEqual(months[0])
  })

  it('shows six anniversary challenges a year, a different set the next year', async () => {
    expect(await poolSize('anniversary')).toBeGreaterThanOrEqual(16)
    const y1 = await featured('anniversary', '2031-06-01')
    const y2 = await featured('anniversary', '2032-06-01')
    expect(y1).toHaveLength(6)
    expect(y2).toHaveLength(6)
    expect(y2).not.toEqual(y1)
    expect(y2.filter((id) => y1.includes(id)).length).toBeLessThan(6)
  })

  it('lists what is on today (not the whole pool) and reports how big the pools are', async () => {
    const s = await alice.rpc('get_challenges_state')
    const globals = s.challenges.filter((c) => !c.is_custom)
    expect(globals.filter((c) => c.kind === 'daily').map((c) => c.id)).toEqual([s.daily_id])
    expect(globals.filter((c) => c.kind === 'weekly').map((c) => c.id)).toEqual([s.weekly_id])
    expect(globals.filter((c) => c.kind === 'anytime')).toHaveLength(await poolSize('anytime'))
    expect(s.pool).toEqual({ daily: await poolSize('daily'), weekly: await poolSize('weekly') })
    expect(JSON.stringify(s).length).toBeLessThan(20000)                                                      // not the 200-card dump it would be otherwise
  })

  it('the couple\'s own daily and weekly challenges join the pool and are always listed and completable', async () => {
    const before = (await alice.rpc('get_challenges_state')).pool
    const [{ id }] = await alice.q(`insert into pairplay.challenges (title, description, kind, points, couple_id, created_by) values ('Our own dare', '', 'daily', 10, $1, $2) returning id`, [couple, alice.uid])
    const s = await alice.rpc('get_challenges_state')
    expect(s.pool.daily).toBe(before.daily + 1)
    expect(s.challenges.find((c) => c.id === id)).toMatchObject({ is_custom: true })
    if (s.daily_id !== id) expect(await alice.rpc('complete_challenge', { p_challenge_id: id })).toMatchObject({ status: 'completed' })   // even when it is not the featured one
    expect((await bob.rpc('get_challenges_state')).challenges.some((c) => c.id === id)).toBe(true)
  })

  it('only the challenge on show can be completed (a big pool cannot be used to farm points)', async () => {
    const s = await alice.rpc('get_challenges_state')
    const other = (await db.query(`select id from pairplay.challenges where kind = 'daily' and couple_id is null and id <> $1 order by title limit 1`, [s.daily_id])).rows[0].id
    await expect(alice.rpc('complete_challenge', { p_challenge_id: other })).rejects.toThrow('not_featured')
    const otherWeekly = (await db.query(`select id from pairplay.challenges where kind = 'weekly' and couple_id is null and id <> $1 order by title limit 1`, [s.weekly_id])).rows[0].id
    await expect(alice.rpc('complete_challenge', { p_challenge_id: otherWeekly })).rejects.toThrow('not_featured')
    expect(await alice.rpc('complete_challenge', { p_challenge_id: s.daily_id })).toMatchObject({ status: 'completed' })
    expect(await alice.rpc('complete_challenge', { p_challenge_id: s.weekly_id })).toMatchObject({ status: 'completed' })
    const anytime = (await db.query(`select id from pairplay.challenges where kind = 'anytime' and couple_id is null order by title limit 1`)).rows[0].id
    expect(await alice.rpc('complete_challenge', { p_challenge_id: anytime })).toMatchObject({ status: 'completed' })     // the anytime menu is unaffected
  })

  it('what the couple has completed stays today\'s challenge, even if challenges are added or retired', async () => {
    const s = await alice.rpc('get_challenges_state')
    await db.query(`insert into pairplay.challenges (title, description, kind, points) select 'Late addition ' || g, 'added later', 'daily', 5 from generate_series(1, 40) g`)
    await db.query(`insert into pairplay.challenges (title, description, kind, points) select 'Late weekly ' || g, 'added later', 'weekly', 20 from generate_series(1, 20) g`)
    for (const who of [alice, bob]) {
      const after = await who.rpc('get_challenges_state')
      expect(after.daily_id).toBe(s.daily_id)
      expect(after.weekly_id).toBe(s.weekly_id)
    }
    expect((await bob.rpc('get_challenges_state')).challenges.find((c) => c.id === s.daily_id)).toMatchObject({ partner_done: true })
  })

  it('refuses a monthsary challenge that is not one of the six on show this month', async () => {
    await db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date where id = $1`, [couple])
    const s = await alice.rpc('get_challenges_state')
    const shown = s.challenges.filter((c) => c.kind === 'monthsary')
    expect(shown).toHaveLength(6)
    const hidden = (await db.query(`select id from pairplay.challenges where kind = 'monthsary' and couple_id is null and not (id = any($1::uuid[])) limit 1`, [shown.map((c) => c.id)])).rows[0].id
    await expect(alice.rpc('complete_challenge', { p_challenge_id: hidden })).rejects.toThrow('not_featured')
    expect(await alice.rpc('complete_challenge', { p_challenge_id: shown[0].id })).toMatchObject({ status: 'completed' })
  })

  it('the migration is idempotent: nothing is added twice and the rotation still works', async () => {
    const counts = () => db.query(`select (select count(*) from pairplay.daily_questions)::int q, (select count(*) from pairplay.challenges)::int c`).then((r) => r.rows[0])
    const before = await counts()
    await db.exec(migration17())
    await db.exec(migration17())
    expect(await counts()).toEqual(before)
    expect((await alice.rpc('get_challenges_state')).daily_id).toBeTruthy()
  })
})

describe('the new content is clean and varied', () => {
  let db, qs, ch
  beforeAll(async () => {
    db = await createDb()
    qs = (await db.query(`select question, category from pairplay.daily_questions`)).rows
    ch = (await db.query(`select kind, title, description, points from pairplay.challenges where couple_id is null`)).rows
  })
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

  it('has no duplicate questions, even after ignoring case and punctuation', () => {
    expect(new Set(qs.map((q) => norm(q.question))).size).toBe(qs.length)
  })

  it('every daily question fits the limits and stays suitable for everyone (no adult wording)', () => {
    for (const { question } of qs) {
      expect(question.length, question).toBeGreaterThanOrEqual(5)
      expect(question.length, question).toBeLessThanOrEqual(300)
      expect(question, question).toMatch(/[?.]$/)
      expect(question, question).not.toMatch(/\b(sex|sexy|sexual|naked|nude|porn|kinky|orgasm|erotic|horny)\b/i)
    }
  })

  it('draws on many themes, with no one theme swamping the rest', () => {
    const by = {}
    for (const { category } of qs) by[category] = (by[category] ?? 0) + 1
    expect(Object.keys(by).length).toBeGreaterThanOrEqual(10)
    for (const [cat, n] of Object.entries(by)) expect(n, cat).toBeLessThanOrEqual(Math.ceil(qs.length * 0.2))
    expect(by.pinoy).toBeGreaterThanOrEqual(40)                                                                // the Filipino-flavored questions are still a strong theme
  })

  it('has no duplicate challenge title within a kind, and every one fits the limits', () => {
    const seen = new Set()
    for (const c of ch) {
      const key = `${c.kind}:${norm(c.title)}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
      expect(c.title.length).toBeLessThanOrEqual(120)
      expect(c.description.length).toBeGreaterThan(10)
      expect(c.description.length).toBeLessThanOrEqual(500)
    }
  })

  it('points stay in proportion to the effort, so the levels still mean something', () => {
    const max = { daily: 15, weekly: 35, anytime: 40, monthsary: 40, anniversary: 60 }
    for (const c of ch) expect(c.points, `${c.kind}: ${c.title}`).toBeLessThanOrEqual(max[c.kind])
  })

  it('every pool is big enough to rotate for a long time', () => {
    const n = (k) => ch.filter((c) => c.kind === k).length
    expect(n('daily')).toBeGreaterThanOrEqual(90)
    expect(n('weekly')).toBeGreaterThanOrEqual(52)
    expect(n('anytime')).toBeGreaterThanOrEqual(30)
    expect(n('monthsary')).toBeGreaterThanOrEqual(24)
    expect(n('anniversary')).toBeGreaterThanOrEqual(16)
  })
})
