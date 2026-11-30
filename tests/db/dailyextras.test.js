import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

describe('daily question extras (migration 16)', () => {
  let db, alice, bob, cara, dan, eve, pia, couple

  const notifs = (c) => c.q(`select title, link from pairplay.notifications where user_id = auth.uid() order by created_at desc`)

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
    eve = client(db, await createUser(db, 'Eve'))
    pia = client(db, await createUser(db, 'Pia'))
    couple = await pairUsers(alice, bob)
    await pairUsers(cara, dan)
    await pia.rpc('create_couple', { p_name: 'Just me' })
  })

  describe('reactions to your partner\'s answer', () => {
    it('the state starts with no reactions and carries the question category', async () => {
      const s = await alice.rpc('get_daily_state')
      expect(s).toMatchObject({ reaction_received: null, reaction_given: null })
      expect(s.question).toHaveProperty('category')
    })

    it('cannot react until both of you have answered', async () => {
      await expect(bob.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('not_revealed')
      await alice.rpc('submit_daily_response', { p_answer: 'Ana says hi' })
      await expect(bob.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('not_revealed')      // Bong has not answered
      await expect(alice.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('not_revealed')    // Ana has no partner answer to react to
    })

    it('after both answer, a reaction reaches the author, and each side sees the right field', async () => {
      await bob.rpc('submit_daily_response', { p_answer: 'Bong says hello' })
      expect(await bob.rpc('react_daily_answer', { p_emoji: '😍' })).toEqual({ ok: true, reaction: '😍' })
      const a = await alice.rpc('get_daily_state')
      const b = await bob.rpc('get_daily_state')
      expect(a).toMatchObject({ reaction_received: '😍', reaction_given: null })
      expect(b).toMatchObject({ reaction_received: null, reaction_given: '😍' })
      expect((await notifs(alice)).some((n) => /reacted 😍 to your answer/.test(n.title))).toBe(true)
    })

    it('a reaction can be changed or cleared, and the history shows both directions', async () => {
      await bob.rpc('react_daily_answer', { p_emoji: '🔥' })
      await alice.rpc('react_daily_answer', { p_emoji: '🥹' })
      const [today] = await alice.rpc('get_daily_history', { p_limit: 5 })
      expect(today).toMatchObject({ my_answer: 'Ana says hi', partner_answer: 'Bong says hello', reaction_received: '🔥', reaction_given: '🥹' })
      expect(await bob.rpc('react_daily_answer', { p_emoji: null })).toEqual({ ok: true, reaction: null })
      expect((await alice.rpc('get_daily_state')).reaction_received).toBeNull()
      await bob.rpc('react_daily_answer', { p_emoji: '   ' })                                        // blank clears too
    })

    it('refuses an over-long reaction, an outsider, and a pending couple', async () => {
      await expect(bob.rpc('react_daily_answer', { p_emoji: 'x'.repeat(9) })).rejects.toThrow('invalid_reaction')
      await expect(eve.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('partner_required')
      await expect(pia.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('partner_required')
      await expect(cara.rpc('react_daily_answer', { p_emoji: '❤️' })).rejects.toThrow('not_revealed')   // a different couple cannot touch these answers
      expect((await alice.rpc('get_daily_state')).reaction_received).toBeNull()
    })

    it('clients cannot write the reaction column directly', async () => {
      await expect(alice.q(`update pairplay.daily_responses set reaction = '💥' where user_id = auth.uid()`)).rejects.toThrow(/permission denied/)
    })

    it('reactions on an earlier day work too, and a stranger\'s reaction is never visible to others', async () => {
      const qid = (await db.query(`select id from pairplay.daily_questions limit 1`)).rows[0].id
      for (const [uid, ans] of [[alice.uid, 'old a'], [bob.uid, 'old b']]) {
        await db.query(`insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer) values ($1, $2, $3, current_date - 3, $4)`, [qid, couple, uid, ans])
      }
      const d = (await db.query(`select to_char(current_date - 3, 'YYYY-MM-DD') as d`)).rows[0].d
      await bob.rpc('react_daily_answer', { p_emoji: '👏', p_date: d })
      const hist = await alice.rpc('get_daily_history', { p_limit: 10 })
      expect(hist.find((h) => h.date === d)).toMatchObject({ reaction_received: '👏' })
      expect(await cara.rpc('get_daily_history', { p_limit: 10 })).toEqual([])
    })
  })

  describe('history length', () => {
    it('returns up to 365 days and clamps anything larger', async () => {
      const qid = (await db.query(`select id from pairplay.daily_questions limit 1`)).rows[0].id
      await db.query(`insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer)
                      select $1, $2, $3, current_date - g, 'filler ' || g from generate_series(10, 129) g`, [qid, couple, alice.uid])
      expect((await alice.rpc('get_daily_history', { p_limit: 365 })).length).toBeGreaterThan(100)
      expect((await alice.rpc('get_daily_history', { p_limit: 100000 })).length).toBeLessThanOrEqual(365)
      expect((await alice.rpc('get_daily_history', { p_limit: 3 })).length).toBe(3)
    })
  })

  describe('"I\'m waiting for your answer" nudge', () => {
    it('only after you answered, only while your partner has not, and only once per 12 hours', async () => {
      await expect(dan.rpc('nudge_daily_answer')).rejects.toThrow('answer_first')
      await cara.rpc('submit_daily_response', { p_answer: 'Cara first' })
      expect(await cara.rpc('nudge_daily_answer')).toEqual({ ok: true })
      const got = await notifs(dan)
      expect(got.some((n) => /Cara is waiting for your answer/.test(n.title) && n.link === '/daily')).toBe(true)
      await expect(cara.rpc('nudge_daily_answer')).rejects.toThrow('already_nudged')
    })

    it('is refused once the partner has answered, for outsiders and for a pending couple', async () => {
      await dan.rpc('submit_daily_response', { p_answer: 'Dan second' })
      await expect(cara.rpc('nudge_daily_answer')).rejects.toThrow('already_answered')
      await expect(eve.rpc('nudge_daily_answer')).rejects.toThrow('partner_required')
      await expect(pia.rpc('nudge_daily_answer')).rejects.toThrow('partner_required')
      await expect(client(db, null).rpc('nudge_daily_answer')).rejects.toThrow()
    })
  })

  it('the migration is idempotent and keeps answers and reactions', async () => {
    await alice.rpc('react_daily_answer', { p_emoji: '❤️' }).catch(() => {})
    const before = (await db.query(`select count(*)::int n from pairplay.daily_responses`)).rows[0].n
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000016_daily_extras.sql'), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    expect((await db.query(`select count(*)::int n from pairplay.daily_responses`)).rows[0].n).toBe(before)
    expect((await alice.rpc('get_daily_state')).my_answer).toBe('Ana says hi')
  })
})
