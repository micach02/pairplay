import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers, gameId } from './harness.js'

const NEW = ['wyr-bisaya', 'this-or-that-pinoy', 'pinoy-trivia', 'fiesta-truth-or-dare', 'pamilya-pangarap', 'our-story-bisaya', 'kilala-bisaya',
  'init-wyr', 'init-truth-dare', 'init-guess-me', 'init-this-or-that']
const OLD = ['pili-a-bisaya', 'kani-o-kana', 'bisaya-trivia', 'unsa-ni', 'kasing-kasing', 'handumanan', 'tinuod-o-hagit', 'init-pili-a', 'init-tinuod-hagit', 'init-kilala-ko-ka', 'init-kani-kana']
const NAUGHTY = NEW.filter((s) => s.startsWith('init-'))
const counts = (db) => db.query(`select (select count(*) from pairplay.games) g, (select count(*) from pairplay.game_questions) q,
  (select count(*) from pairplay.challenges) c, (select count(*) from pairplay.daily_questions) d`).then((r) => r.rows[0])

describe('Bisaya/Pinoy pack + adults-only games', () => {
  let db
  beforeAll(async () => {
    db = await createDb()
  })

  it('adds all 11 games with enough content', async () => {
    const r = await db.query(`select g.slug, count(q.id)::int n from pairplay.games g left join pairplay.game_questions q on q.game_id = g.id where g.slug = any($1) group by g.slug`, [NEW])
    expect(r.rows).toHaveLength(11)
    for (const row of r.rows) expect(row.n, row.slug).toBeGreaterThanOrEqual(18)
  })

  it('local terms are explained with short tips, and the pack is written in English', async () => {
    const tips = await db.query(`select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id where g.slug = any($1) and q.hint is not null`, [NEW])
    expect(tips.rows[0].n).toBeGreaterThanOrEqual(15)
    // no Cebuano sentence openers left from the first draft
    const ceb = await db.query(`select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
      where g.slug = any($1) and (q.prompt ~* '^(unsay|unsa ang|asa ta|kanus-a|kinsa|asa nimo)\\m' or q.prompt ~* 'imong pilion')`, [NEW])
    expect(ceb.rows[0].n).toBe(0)
  })

  it('adults-only games are tagged "naughty" (and spicy) and nothing else is', async () => {
    const r = await db.query(`select slug from pairplay.games where 'naughty' = any(tags) order by slug`)
    expect(r.rows.map((x) => x.slug)).toEqual([...NAUGHTY].sort())
    const sp = await db.query(`select count(*)::int n from pairplay.games where slug = any($1) and difficulty <> 'spicy'`, [NAUGHTY])
    expect(sp.rows[0].n).toBe(0)
  })

  it('every pack game is tagged bisaya + pinoy', async () => {
    const r = await db.query(`select count(*)::int n from pairplay.games where slug = any($1) and 'bisaya' = any(tags) and 'pinoy' = any(tags)`, [NEW])
    expect(r.rows[0].n).toBe(11)
  })

  it('trivia keys exist for every question and the correct answer is spread over positions', async () => {
    for (const slug of ['pinoy-trivia']) {
      const keys = await db.query(`select o.position from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
        join pairplay.game_question_keys k on k.question_id = q.id join pairplay.game_question_options o on o.id = k.correct_option_id where g.slug = $1`, [slug])
      const total = (await db.query(`select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id where g.slug = $1`, [slug])).rows[0].n
      expect(keys.rows, slug).toHaveLength(total)
      expect(new Set(keys.rows.map((x) => x.position)).size, slug).toBeGreaterThanOrEqual(3)
    }
  })

  it('choice questions have 2-4 options', async () => {
    const r = await db.query(`select q.id from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
      where g.slug = any($1) and q.question_type = 'choice'
        and (select count(*) from pairplay.game_question_options o where o.question_id = q.id) not between 2 and 4`, [NEW])
    expect(r.rows).toEqual([])
  })

  it('is idempotent: re-running the migration duplicates nothing', async () => {
    const before = await counts(db)
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000008_bisaya_pinoy_pack.sql'), 'utf8')
    await db.exec(sql)
    expect(await counts(db)).toEqual(before)
  })

  it('retires the earlier Bisaya-language draft if it is installed, without touching the new games', async () => {
    const cat = (await db.query(`select id from pairplay.game_categories where slug = 'bisaya-pinoy'`)).rows[0].id
    await db.query(`insert into pairplay.games (slug, title, description, category_id, engine) values ('pili-a-bisaya', 'old', 'old', $1, 'match_choice')`, [cat])
    await db.query(`insert into pairplay.challenges (title, description, kind) values ('Karaoke duet', 'old draft', 'weekly')`)
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000008_bisaya_pinoy_pack.sql'), 'utf8')
    await db.exec(sql)
    const old = await db.query(`select slug, is_active from pairplay.games where slug = any($1)`, [OLD])
    expect(old.rows.length).toBeGreaterThan(0)
    expect(old.rows.every((r) => r.is_active === false)).toBe(true)
    const fresh = await db.query(`select count(*)::int n from pairplay.games where slug = any($1) and is_active`, [NEW])
    expect(fresh.rows[0].n).toBe(11)
    const ch = await db.query(`select is_active from pairplay.challenges where title in ('Karaoke duet', 'Tinikling dance challenge') order by title`)
    expect(ch.rows.map((r) => r.is_active)).toEqual([false, true])                 // old retired, new "Tinikling dance challenge" untouched by the re-run
  })

  it('tips and game tags reach clients via get_room_state, trivia keys stay hidden, and a naughty game plays through the normal engine', async () => {
    const a = client(db, await createUser(db, 'Ana'))
    const b = client(db, await createUser(db, 'Bong'))
    await pairUsers(a, b)
    const { room_id, code } = await a.rpc('create_room', { p_game_id: await gameId(db, 'pinoy-trivia'), p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
    await b.rpc('join_room', { p_code: code })
    await b.rpc('set_ready', { p_room_id: room_id, p_ready: true })
    await a.rpc('start_game', { p_room_id: room_id })
    const s = await a.rpc('get_room_state', { p_room_id: room_id })
    expect(s.rounds[0].question).toHaveProperty('hint')
    expect(s.game.tags).toContain('bisaya')
    expect(s.rounds[0].key).toBeNull()
    expect(JSON.stringify(s.rounds[0].question)).not.toMatch(/correct/i)

    const n = await a.rpc('create_room', { p_game_id: await gameId(db, 'init-truth-dare'), p_mode: 'together', p_settings: { rounds: 3 } })
    await a.rpc('start_game', { p_room_id: n.room_id })
    const ns = await a.rpc('get_room_state', { p_room_id: n.room_id })
    await a.rpc('td_pick', { p_round_id: ns.rounds[0].id, p_kind: 'dare' })
    const after = await a.rpc('get_room_state', { p_room_id: n.room_id })
    expect(after.rounds[0].question.type).toBe('dare')
    expect(after.rounds[0].question).toHaveProperty('hint')
    expect(after.game.tags).toContain('naughty')
  })
})
