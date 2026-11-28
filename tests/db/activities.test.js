import { describe, it, expect, beforeAll } from 'vitest'
import { createDb, createUser, client, pairUsers } from './harness.js'

describe('couple activities', () => {
  let db, alice, bob, eve, couple

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Alice'))
    bob = client(db, await createUser(db, 'Bob'))
    eve = client(db, await createUser(db, 'Eve'))
    couple = await pairUsers(alice, bob)
  })

  describe('daily question', () => {
    it('serves the same question to both partners and handles a pinned day', async () => {
      const a = await alice.rpc('get_daily_state')
      const b = await bob.rpc('get_daily_state')
      expect(a.question.id).toBe(b.question.id)
      expect(a.my_answer).toBeNull()
      await db.query(`insert into pairplay.daily_questions (question, scheduled_for) values ('Pinned question for today?', (now() at time zone 'utc')::date)`)
      expect((await alice.rpc('get_daily_state')).question.question).toBe('Pinned question for today?')
    })
    it('validates input and requires a couple', async () => {
      await expect(alice.rpc('submit_daily_response', { p_answer: '  ' })).rejects.toThrow('invalid_answer')
      await expect(eve.rpc('submit_daily_response', { p_answer: 'hi' })).rejects.toThrow('not_in_couple')
    })
    it('lets the author edit until the partner has answered, then keeps history', async () => {
      await alice.rpc('submit_daily_response', { p_answer: 'first' })
      await alice.rpc('submit_daily_response', { p_answer: 'edited' })
      expect((await alice.rpc('get_daily_state')).my_answer).toBe('edited')
      await bob.rpc('submit_daily_response', { p_answer: 'bob says' })
      const hist = await bob.rpc('get_daily_history', { p_limit: 10 })
      expect(hist).toHaveLength(1)
      expect(hist[0]).toMatchObject({ my_answer: 'bob says', partner_answer: 'edited' })
    })
  })

  describe('challenges', () => {
    it('picks a daily and weekly challenge and tracks completion per person', async () => {
      const st = await alice.rpc('get_challenges_state')
      expect(st.daily_id).toBeTruthy()
      expect(st.weekly_id).toBeTruthy()
      expect(st.challenges.length).toBeGreaterThanOrEqual(20)
      expect((await bob.rpc('get_challenges_state')).daily_id).toBe(st.daily_id)

      expect(await alice.rpc('complete_challenge', { p_challenge_id: st.daily_id, p_note: 'done!' })).toMatchObject({ status: 'completed' })
      expect(await alice.rpc('complete_challenge', { p_challenge_id: st.daily_id })).toMatchObject({ status: 'already_done' })
      const after = await bob.rpc('get_challenges_state')
      const row = after.challenges.find((c) => c.id === st.daily_id)
      expect(row).toMatchObject({ my_done: false, partner_done: true })
      expect(after.history).toHaveLength(1)
      expect(after.total_points).toBeGreaterThan(0)
    })
    it('rejects unknown / foreign challenges and non-members', async () => {
      await expect(eve.rpc('complete_challenge', { p_challenge_id: (await alice.rpc('get_challenges_state')).daily_id })).rejects.toThrow('not_in_couple')
      await expect(alice.rpc('complete_challenge', { p_challenge_id: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow('challenge_not_found')
    })
    it('supports custom couple challenges that only that couple sees', async () => {
      await alice.q(`insert into pairplay.challenges (title, description, kind, points, couple_id, created_by) values ('Bake bread', '', 'anytime', 15, $1, $2)`, [couple, alice.uid])
      const st = await bob.rpc('get_challenges_state')
      const custom = st.challenges.find((c) => c.title === 'Bake bread')
      expect(custom.is_custom).toBe(true)
      expect(await bob.rpc('complete_challenge', { p_challenge_id: custom.id })).toMatchObject({ status: 'completed', points: 15 })
    })
  })

  describe('love notes', () => {
    it('sends, reads, favourites and reacts', async () => {
      const id = await alice.rpc('send_love_note', { p_body: '  You are my favorite  ' })
      expect(await bob.q(`select body, read_at, sender_id from pairplay.love_notes`)).toMatchObject([{ body: 'You are my favorite', read_at: null }])
      await bob.rpc('mark_notes_read')
      expect((await alice.q(`select read_at from pairplay.love_notes`))[0].read_at).not.toBeNull()
      expect(await bob.rpc('toggle_note_favorite', { p_note_id: id })).toBe(true)
      expect(await bob.rpc('toggle_note_favorite', { p_note_id: id })).toBe(false)
      await bob.rpc('set_note_reaction', { p_note_id: id, p_emoji: '❤️' })
      expect((await alice.q(`select reactions from pairplay.love_notes`))[0].reactions[bob.uid]).toBe('❤️')
      await bob.rpc('set_note_reaction', { p_note_id: id, p_emoji: null })
      expect((await alice.q(`select reactions from pairplay.love_notes`))[0].reactions).toEqual({})
    })
    it('validates and rate-limits', async () => {
      await expect(alice.rpc('send_love_note', { p_body: '   ' })).rejects.toThrow('invalid_note')
      await expect(alice.rpc('send_love_note', { p_body: 'x'.repeat(1001) })).rejects.toThrow('invalid_note')
      let err
      for (let i = 0; i < 35; i++) { try { await alice.rpc('send_love_note', { p_body: 'spam ' + i }) } catch (e) { err = e; break } }
      expect(err?.message).toBe('rate_limited')
    })
    it('only the sender can delete a note', async () => {
      const [{ id }] = await alice.q(`select id from pairplay.love_notes order by created_at limit 1`)
      await bob.q(`delete from pairplay.love_notes where id = $1`, [id])
      expect(await alice.q(`select 1 from pairplay.love_notes where id = $1`, [id])).toHaveLength(1)
      await alice.q(`delete from pairplay.love_notes where id = $1`, [id])
      expect(await alice.q(`select 1 from pairplay.love_notes where id = $1`, [id])).toHaveLength(0)
    })
  })

  describe('streak & milestones', () => {
    const seedDays = async (days) => {
      await db.query(`delete from pairplay.daily_responses where couple_id = $1`, [couple])
      await db.query(`delete from pairplay.challenge_completions where couple_id = $1`, [couple])
      const qid = (await db.query(`select id from pairplay.daily_questions limit 1`)).rows[0].id
      for (const off of days) {
        await db.query(`insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer)
          values ($1, $2, $3, ((now() at time zone 'utc')::date - $4::int), 'x') on conflict do nothing`, [qid, couple, alice.uid, off])
      }
    }
    it('counts consecutive days and tolerates a single missed day', async () => {
      await seedDays([0, 1, 2, 3])
      expect(await alice.rpc('get_streak')).toMatchObject({ current: 4, best: 4, active_today: true })
      await seedDays([0, 1, 3, 4])                 // one missed day (2) is forgiven
      expect(await alice.rpc('get_streak')).toMatchObject({ current: 4, best: 4 })
    })
    it('never punishes a break: current resets, best is kept', async () => {
      await seedDays([5, 6, 7, 8, 9])              // last activity 5 days ago
      const s = await alice.rpc('get_streak')
      expect(s).toMatchObject({ current: 0, best: 5, active_today: false })
      await seedDays([])
      expect(await alice.rpc('get_streak')).toMatchObject({ current: 0, best: 0, total_days: 0 })
    })
    it('awards each milestone exactly once and notifies', async () => {
      await seedDays([0, 1, 2, 3, 4, 5, 6])
      const m1 = await alice.rpc('refresh_milestones')
      const kinds = m1.map((m) => m.kind)
      expect(kinds).toContain('streak_3')
      expect(kinds).toContain('streak_7')
      const m2 = await alice.rpc('refresh_milestones')
      expect(m2).toHaveLength(m1.length)
      const n = await bob.q(`select count(*)::int c from pairplay.notifications where kind = 'milestone' and title like '%One Week Strong%'`)
      expect(n[0].c).toBe(1)
    })
  })

  describe('reminders', () => {
    it('creates de-duplicated reminders for upcoming and yearly-repeating events', async () => {
      await alice.q(`insert into pairplay.couple_events (couple_id, title, event_date, repeats_yearly, reminder_days_before)
        values ($1, 'Birthday', ((now() at time zone 'utc')::date + 2) - interval '5 years', true, 3)`, [couple])
      await alice.q(`insert into pairplay.couple_events (couple_id, title, event_date, reminder_days_before) values ($1, 'Far away', ((now() at time zone 'utc')::date + 90), 3)`, [couple])
      expect(await alice.rpc('sync_reminders')).toBe(1)
      expect(await alice.rpc('sync_reminders')).toBe(1)           // evaluated again...
      const n = await alice.q(`select title from pairplay.notifications where kind = 'event_reminder'`)
      expect(n).toHaveLength(1)                                   // ...but stored once
      expect(n[0].title).toMatch(/Birthday is in 2 day/)
    })
    it('anniversary on the couple row also triggers reminders', async () => {
      await alice.q(`update pairplay.couples set anniversary = ((now() at time zone 'utc')::date + 3) - interval '2 years' where id = $1`, [couple])
      expect(await bob.rpc('sync_reminders')).toBeGreaterThanOrEqual(1)
      expect((await bob.q(`select title from pairplay.notifications where kind = 'event_reminder'`)).some((r) => /anniversary/i.test(r.title))).toBe(true)
    })
  })

  describe('couple scoreboard', () => {
    it('summarises challenges, wins and favourites without exposing the partner scores of other couples', async () => {
      const st = await alice.rpc('get_couple_stats')
      expect(st).toHaveProperty('games_played')
      expect(st).toHaveProperty('challenges_completed')
      const eveStats = await eve.rpc('get_couple_stats')
      expect(eveStats.challenges_completed).toBe(0)
    })
  })
})
