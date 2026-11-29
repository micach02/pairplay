import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers, gameId } from './harness.js'

const NEW = ['wyr-bisaya', 'this-or-that-pinoy', 'pinoy-trivia', 'fiesta-truth-or-dare', 'pamilya-pangarap', 'our-story-bisaya', 'kilala-bisaya',
  'init-wyr', 'init-truth-dare', 'init-guess-me', 'init-this-or-that']
const OLD = ['pili-a-bisaya', 'kani-o-kana', 'bisaya-trivia', 'unsa-ni', 'kasing-kasing', 'handumanan', 'tinuod-o-hagit', 'init-pili-a', 'init-tinuod-hagit', 'init-kilala-ko-ka', 'init-kani-kana']
const INTIMACY = ['intimacy-desire-menu', 'intimacy-this-or-that', 'intimacy-truth-dare', 'intimacy-guess-me', 'intimacy-after-dark-talk']
const NAUGHTY = [...NEW.filter((s) => s.startsWith('init-')), ...INTIMACY]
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

  it('adults-only games (Init + Intimacy) are tagged "naughty" (and spicy) and nothing else is', async () => {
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

  describe('Intimacy pack (18+, explicit tier)', () => {
    it('adds 5 games with plenty of content, in their own category', async () => {
      const r = await db.query(`select g.slug, g.engine, count(q.id)::int n from pairplay.games g join pairplay.game_categories c on c.id = g.category_id
        left join pairplay.game_questions q on q.game_id = g.id where c.slug = 'intimacy-18' group by g.slug, g.engine order by g.slug`)
      expect(r.rows.map((x) => x.slug)).toEqual([...INTIMACY].sort())
      for (const row of r.rows) expect(row.n, row.slug).toBeGreaterThanOrEqual(20)
      expect(new Set(r.rows.map((x) => x.engine))).toEqual(new Set(['match_choice', 'truth_dare', 'guess_subject', 'open_share']))
    })

    it('every intimacy game carries every 18+ protection tag: naughty + explicit, spicy, never featured', async () => {
      const r = await db.query(`select slug, tags, difficulty, is_featured from pairplay.games where slug = any($1)`, [INTIMACY])
      expect(r.rows).toHaveLength(5)
      for (const g of r.rows) {
        expect(g.tags, g.slug).toEqual(expect.arrayContaining(['naughty', 'explicit', 'intimacy']))
        expect(g.difficulty, g.slug).toBe('spicy')
        expect(g.is_featured, g.slug).toBe(false)
      }
      // only these games are explicit
      const ex = await db.query(`select slug from pairplay.games where 'explicit' = any(tags) order by slug`)
      expect(ex.rows.map((x) => x.slug)).toEqual([...INTIMACY].sort())
    })

    it('the desire menu is a three-way yes / maybe / no, and the rest of the choice questions have 2 options', async () => {
      const r = await db.query(`select q.id, (select count(*) from pairplay.game_question_options o where o.question_id = q.id)::int n
        from pairplay.game_questions q join pairplay.games g on g.id = q.game_id where g.slug = 'intimacy-desire-menu'`)
      expect(r.rows.length).toBeGreaterThanOrEqual(30)
      expect(r.rows.every((x) => x.n === 3)).toBe(true)
      const t = await db.query(`select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id
        where g.slug = 'intimacy-this-or-that' and (select count(*) from pairplay.game_question_options o where o.question_id = q.id) <> 2`)
      expect(t.rows[0].n).toBe(0)
    })

    it('truth or dare has both truths and dares, and consent / safe-word wording is present', async () => {
      const r = await db.query(`select question_type, count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id where g.slug = 'intimacy-truth-dare' group by 1 order by 1`)
      const by = Object.fromEntries(r.rows.map((x) => [x.question_type, x.n]))
      expect(by.truth).toBeGreaterThanOrEqual(12)
      expect(by.dare).toBeGreaterThanOrEqual(12)
      const note = await db.query(`select count(*)::int n from pairplay.games where slug = any($1) and instructions ilike '%skip%' and instructions ilike '%18+%'`, [INTIMACY])
      expect(note.rows[0].n).toBe(5)
      const safe = await db.query(`select count(*)::int n from pairplay.game_questions q join pairplay.games g on g.id = q.game_id where g.slug = 'intimacy-desire-menu' and q.prompt ilike '%safe word%'`)
      expect(safe.rows[0].n).toBeGreaterThanOrEqual(2)
    })

    it('is idempotent: re-running migration 10 duplicates nothing', async () => {
      const before = await counts(db)
      await db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000010_intimacy_games.sql'), 'utf8'))
      expect(await counts(db)).toEqual(before)
    })

    it('plays through the normal engines, in both modes, with the naughty/explicit tags reaching clients', async () => {
      const a = client(db, await createUser(db, 'Ari'))
      const b = client(db, await createUser(db, 'Bea'))
      await pairUsers(a, b)
      const { room_id, code } = await a.rpc('create_room', { p_game_id: await gameId(db, 'intimacy-desire-menu'), p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
      await b.rpc('join_room', { p_code: code })
      await b.rpc('set_ready', { p_room_id: room_id, p_ready: true })
      await a.rpc('start_game', { p_room_id: room_id })
      const s = await a.rpc('get_room_state', { p_room_id: room_id })
      expect(s.game.tags).toEqual(expect.arrayContaining(['naughty', 'explicit']))
      expect(s.rounds[0].question.options).toHaveLength(3)
      const opts = s.rounds[0].question.options
      const pa = s.players.find((p) => p.controller_id === a.uid)
      const pb = s.players.find((p) => p.controller_id === b.uid)
      await a.rpc('submit_answer', { p_round_id: s.rounds[0].id, p_player_id: pa.id, p_option_id: opts[0].id })
      await b.rpc('submit_answer', { p_round_id: s.rounds[0].id, p_player_id: pb.id, p_option_id: opts[0].id })
      const after = await a.rpc('get_room_state', { p_room_id: room_id })
      expect(after.rounds[0]).toMatchObject({ status: 'revealed', matched: true })

      for (const slug of ['intimacy-truth-dare', 'intimacy-after-dark-talk', 'intimacy-guess-me', 'intimacy-this-or-that']) {
        const r = await a.rpc('create_room', { p_game_id: await gameId(db, slug), p_mode: 'together', p_settings: { rounds: 3 } })
        await a.rpc('start_game', { p_room_id: r.room_id })
        const st = await a.rpc('get_room_state', { p_room_id: r.room_id })
        expect(st.rounds.length, slug).toBeGreaterThanOrEqual(1)
        expect(st.game.tags, slug).toContain('explicit')
      }
    })
  })
})
