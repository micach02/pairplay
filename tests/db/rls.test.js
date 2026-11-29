import { describe, it, expect, beforeAll } from 'vitest'
import { createDb, createUser, client, pairUsers, gameId } from './harness.js'

// Two couples (Alice+Bob, Cara+Dan) and a loner (Eve). Nobody may cross the boundaries.
describe('row level security & privileges', () => {
  let db, alice, bob, cara, dan, eve, anon, coupleA, coupleB, adminId

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Alice'))
    bob = client(db, await createUser(db, 'Bob'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
    eve = client(db, await createUser(db, 'Eve'))
    anon = client(db, null)
    coupleA = await pairUsers(alice, bob)
    coupleB = await pairUsers(cara, dan)
    adminId = await createUser(db, 'Root')
    await db.query(`update pairplay.profiles set role = 'admin' where id = $1`, [adminId])
  })

  describe('anonymous visitors', () => {
    it('cannot read or call anything', async () => {
      for (const t of ['profiles', 'couples', 'games', 'game_questions', 'love_notes', 'memories', 'game_rooms']) {
        await expect(anon.q(`select * from pairplay.${t}`)).rejects.toThrow(/permission denied/)
      }
      await expect(anon.rpc('get_couple_stats')).rejects.toThrow(/permission denied/)
      await expect(anon.rpc('create_room', { p_game_id: await gameId(db, 'this-or-that'), p_mode: 'together' })).rejects.toThrow(/permission denied/)
    })
  })

  describe('profiles', () => {
    it('are visible to yourself and your partner only', async () => {
      expect(await alice.q(`select 1 from pairplay.profiles where id = $1`, [alice.uid])).toHaveLength(1)
      expect(await alice.q(`select 1 from pairplay.profiles where id = $1`, [bob.uid])).toHaveLength(1)
      expect(await alice.q(`select 1 from pairplay.profiles where id = $1`, [cara.uid])).toHaveLength(0)
      expect(await eve.q(`select 1 from pairplay.profiles where id <> $1`, [eve.uid])).toHaveLength(0)
    })
    it('give a partner the bio and join date to show on their profile page, and nobody else', async () => {
      await bob.q(`update pairplay.profiles set bio = 'Coffee and bad puns', preferred_name = 'Bobby' where id = auth.uid()`)
      const seen = await alice.q(`select display_name, preferred_name, bio, created_at from pairplay.profiles where id = $1`, [bob.uid])
      expect(seen).toMatchObject([{ display_name: 'Bob', preferred_name: 'Bobby', bio: 'Coffee and bad puns' }])
      expect(seen[0].created_at).toBeTruthy()
      // the partner's join date in the shared space is readable too
      const joined = await alice.q(`select joined_at from pairplay.couple_members where user_id = $1`, [bob.uid])
      expect(joined).toHaveLength(1)
      // a stranger, another couple and a loner see nothing of Bob's profile
      for (const other of [cara, dan, eve]) {
        expect(await other.q(`select bio from pairplay.profiles where id = $1`, [bob.uid])).toEqual([])
      }
    })
    it('stop being visible once the couple is unlinked', async () => {
      const x = client(db, await createUser(db, 'Xan'))
      const y = client(db, await createUser(db, 'Yui'))
      await pairUsers(x, y)
      await y.q(`update pairplay.profiles set bio = 'secret about me' where id = auth.uid()`)
      expect(await x.q(`select bio from pairplay.profiles where id = $1`, [y.uid])).toMatchObject([{ bio: 'secret about me' }])
      await x.rpc('unlink_couple', { p_erase_shared: false })
      expect(await x.q(`select bio from pairplay.profiles where id = $1`, [y.uid])).toEqual([])
      expect(await y.q(`select bio from pairplay.profiles where id = $1`, [x.uid])).toEqual([])
    })
    it('cannot be edited by someone else', async () => {
      await alice.q(`update pairplay.profiles set display_name = 'Hacked' where id = $1`, [bob.uid])
      expect((await bob.q(`select display_name from pairplay.profiles where id = auth.uid()`))[0].display_name).toBe('Bob')
    })
    it('cannot be used to escalate to admin', async () => {
      await expect(eve.q(`update pairplay.profiles set role = 'admin' where id = auth.uid()`)).rejects.toThrow(/permission denied/)
      await expect(alice.rpc('admin_stats')).rejects.toThrow('not_authorized')
    })
  })

  describe('couples & invitations', () => {
    it('only members see their couple, members and codes', async () => {
      expect(await alice.q(`select 1 from pairplay.couples`)).toHaveLength(1)
      expect(await eve.q(`select 1 from pairplay.couples`)).toHaveLength(0)
      expect(await eve.q(`select 1 from pairplay.couple_members`)).toHaveLength(0)
      expect(await eve.q(`select 1 from pairplay.couple_invitations`)).toHaveLength(0)
    })
    it('cannot be tampered with directly', async () => {
      await expect(alice.q(`update pairplay.couples set status = 'unlinked' where id = $1`, [coupleA])).rejects.toThrow(/permission denied/)
      await expect(eve.q(`insert into pairplay.couple_members (couple_id, user_id) values ($1, $2)`, [coupleA, eve.uid])).rejects.toThrow(/permission denied/)
      await expect(eve.q(`insert into pairplay.couple_invitations (couple_id, invited_by, code, expires_at) values ($1, $2, 'AAAAAAAA', now() + interval '1 day')`, [coupleA, eve.uid])).rejects.toThrow(/permission denied/)
      // renaming the couple is allowed for members only
      await alice.q(`update pairplay.couples set name = 'A&B' where id = $1`, [coupleA])
      await eve.q(`update pairplay.couples set name = 'Mine' where id = $1`, [coupleA])
      expect((await bob.q(`select name from pairplay.couples`))[0].name).toBe('A&B')
    })
  })

  describe('private couple data', () => {
    it('love notes never cross couples and cannot be forged', async () => {
      await alice.rpc('send_love_note', { p_body: 'secret from Alice' })
      expect((await bob.q(`select body from pairplay.love_notes`)).map((n) => n.body)).toEqual(['secret from Alice'])
      expect(await cara.q(`select * from pairplay.love_notes`)).toHaveLength(0)
      expect(await eve.q(`select * from pairplay.love_notes`)).toHaveLength(0)
      await expect(eve.rpc('send_love_note', { p_body: 'hi' })).rejects.toThrow('not_in_couple')
      await expect(eve.q(`insert into pairplay.love_notes (couple_id, sender_id, body) values ($1, $2, 'x')`, [coupleA, eve.uid])).rejects.toThrow(/permission denied/)
      await expect(cara.rpc('toggle_note_favorite', { p_note_id: (await alice.q(`select id from pairplay.love_notes`))[0].id })).rejects.toThrow('not_authorized')
    })

    it('memories are restricted to the couple and uploads must use the couple folder', async () => {
      await alice.q(`insert into pairplay.memories (couple_id, uploaded_by, storage_path, caption) values ($1, $2, $3, 'Paris')`,
        [coupleA, alice.uid, `${coupleA}/a.jpg`])
      expect(await bob.q(`select caption from pairplay.memories`)).toHaveLength(1)
      expect(await cara.q(`select * from pairplay.memories`)).toHaveLength(0)
      await expect(cara.q(`insert into pairplay.memories (couple_id, uploaded_by, storage_path) values ($1, $2, $3)`,
        [coupleA, cara.uid, `${coupleA}/b.jpg`])).rejects.toThrow(/row-level security/)
      await expect(alice.q(`insert into pairplay.memories (couple_id, uploaded_by, storage_path) values ($1, $2, $3)`,
        [coupleA, alice.uid, `${coupleB}/sneaky.jpg`])).rejects.toThrow(/row-level security/)
      // Bob can edit the caption but can't repoint the file or the owner
      await bob.q(`update pairplay.memories set caption = 'Paris!' where couple_id = $1`, [coupleA])
      await expect(bob.q(`update pairplay.memories set storage_path = 'x/y.jpg' where couple_id = $1`, [coupleA])).rejects.toThrow(/permission denied/)
      // only the uploader may delete
      await bob.q(`delete from pairplay.memories where couple_id = $1`, [coupleA])
      expect(await alice.q(`select 1 from pairplay.memories`)).toHaveLength(1)
      await alice.q(`delete from pairplay.memories where couple_id = $1`, [coupleA])
      expect(await alice.q(`select 1 from pairplay.memories`)).toHaveLength(0)
    })

    it('storage policies tie the private bucket to couple membership', async () => {
      const path = `${coupleA}/photo.jpg`
      await db.query(`insert into storage.objects (bucket_id, name, owner) values ('pairplay-memories', $1, $2)`, [path, alice.uid])
      expect(await bob.q(`select name from storage.objects where bucket_id = 'pairplay-memories'`)).toHaveLength(1)
      expect(await cara.q(`select name from storage.objects where bucket_id = 'pairplay-memories'`)).toHaveLength(0)
      expect(await anon.q(`select name from storage.objects where bucket_id = 'pairplay-memories'`)).toHaveLength(0)
      await expect(cara.q(`insert into storage.objects (bucket_id, name) values ('pairplay-memories', $1)`, [`${coupleA}/evil.jpg`])).rejects.toThrow(/row-level security/)
      await expect(eve.q(`insert into storage.objects (bucket_id, name) values ('pairplay-memories', 'not-a-uuid/x.jpg')`)).rejects.toThrow(/row-level security/)
      const [b] = await db.query(`select file_size_limit, public from storage.buckets where id = 'pairplay-memories'`).then((r) => r.rows)
      expect(b.public).toBe(false)
      expect(Number(b.file_size_limit)).toBeLessThanOrEqual(10 * 1024 * 1024)
    })

    it('avatars: users may only write inside their own folder', async () => {
      await expect(eve.q(`insert into storage.objects (bucket_id, name) values ('pairplay-avatars', $1)`, [`${alice.uid}/me.png`])).rejects.toThrow(/row-level security/)
      await eve.q(`insert into storage.objects (bucket_id, name) values ('pairplay-avatars', $1)`, [`${eve.uid}/me.png`])
    })

    it('calendar events, milestones and challenges stay inside the couple', async () => {
      await alice.q(`insert into pairplay.couple_events (couple_id, title, event_date) values ($1, 'Anniversary', '2024-06-01')`, [coupleA])
      expect(await bob.q(`select 1 from pairplay.couple_events`)).toHaveLength(1)
      expect(await cara.q(`select 1 from pairplay.couple_events`)).toHaveLength(0)
      await expect(cara.q(`insert into pairplay.couple_events (couple_id, title, event_date) values ($1, 'x', '2024-01-01')`, [coupleA])).rejects.toThrow(/row-level security/)
      await alice.q(`insert into pairplay.challenges (title, kind, couple_id, created_by) values ('Our own challenge', 'anytime', $1, $2)`, [coupleA, alice.uid])
      expect((await cara.q(`select title from pairplay.challenges where title = 'Our own challenge'`))).toHaveLength(0)
      expect((await bob.q(`select title from pairplay.challenges where title = 'Our own challenge'`))).toHaveLength(1)
    })
  })

  describe('daily questions reveal rule', () => {
    it('partner answer stays hidden until you answer too', async () => {
      await alice.rpc('submit_daily_response', { p_answer: 'Alice answer' })
      const bobBefore = await bob.rpc('get_daily_state')
      expect(bobBefore).toMatchObject({ partner_answered: true, partner_answer: null })
      expect(await bob.q(`select answer from pairplay.daily_responses`)).toHaveLength(0)       // direct read is blocked too
      await bob.rpc('submit_daily_response', { p_answer: 'Bob answer' })
      const bobAfter = await bob.rpc('get_daily_state')
      expect(bobAfter.partner_answer).toBe('Alice answer')
      expect((await bob.q(`select answer from pairplay.daily_responses order by answer`)).map((r) => r.answer)).toEqual(['Alice answer', 'Bob answer'])
      expect(await cara.q(`select 1 from pairplay.daily_responses`)).toHaveLength(0)
      // answers are final once revealed
      await expect(alice.rpc('submit_daily_response', { p_answer: 'changed' })).rejects.toThrow('already_revealed')
    })
  })

  describe('game data', () => {
    it('catalogue is read-only for regular users', async () => {
      // RLS turns a forbidden UPDATE/DELETE into "0 rows affected" rather than an error
      expect(await eve.q(`update pairplay.games set title = 'x' returning id`)).toHaveLength(0)
      expect(await eve.q(`delete from pairplay.game_questions where couple_id is null returning id`)).toHaveLength(0)
      expect((await db.query(`select count(*)::int n from pairplay.games where title = 'x'`)).rows[0].n).toBe(0)
      expect(await eve.q(`select count(*)::int n from pairplay.game_questions`).then((x) => x[0].n)).toBeGreaterThan(100)
    })

    it('rooms, rounds, answers and scores cannot be written directly', async () => {
      const gid = await gameId(db, 'would-you-rather')
      await expect(alice.q(`insert into pairplay.game_rooms (code, game_id, host_id, mode, expires_at) values ('HACK01', $1, $2, 'ldr', now() + interval '1 hour')`, [gid, alice.uid])).rejects.toThrow(/permission denied/)
      const { room_id } = await alice.rpc('create_room', { p_game_id: gid, p_mode: 'together', p_settings: { rounds: 3 } })
      await alice.rpc('start_game', { p_room_id: room_id })
      await expect(alice.q(`update pairplay.game_scores set points = 9999 where room_id = $1`, [room_id])).rejects.toThrow(/permission denied/)
      await expect(alice.q(`update pairplay.game_rooms set status = 'completed' where id = $1`, [room_id])).rejects.toThrow(/permission denied/)
      await expect(alice.q(`delete from pairplay.game_answers where room_id = $1`, [room_id])).rejects.toThrow(/permission denied/)
    })

    it("another couple cannot read a room's rows even by id", async () => {
      const gid = await gameId(db, 'would-you-rather')
      const { room_id } = await alice.rpc('create_room', { p_game_id: gid, p_mode: 'ldr' })
      for (const t of ['game_rooms', 'game_players', 'game_rounds', 'game_scores', 'game_answers']) {
        const col = t === 'game_rooms' ? 'id' : 'room_id'
        expect(await cara.q(`select 1 from pairplay.${t} where ${col} = $1`, [room_id])).toHaveLength(0)
      }
      await expect(cara.rpc('set_ready', { p_room_id: room_id, p_ready: true })).rejects.toThrow('not_authorized')
      await expect(cara.rpc('cancel_room', { p_room_id: room_id })).rejects.toThrow('not_authorized')
    })

    it('custom questions are private to the couple', async () => {
      const gid = await gameId(db, 'memory-lane')
      await alice.q(`insert into pairplay.game_questions (game_id, prompt, question_type, couple_id, created_by) values ($1, 'Which cafe was our first date at?', 'text', $2, $3)`, [gid, coupleA, alice.uid])
      expect(await bob.q(`select 1 from pairplay.game_questions where prompt like 'Which cafe%'`)).toHaveLength(1)
      expect(await cara.q(`select 1 from pairplay.game_questions where prompt like 'Which cafe%'`)).toHaveLength(0)
      // global content cannot be forged by a user
      await expect(eve.q(`insert into pairplay.game_questions (game_id, prompt, question_type) values ($1, 'Spam question', 'text')`, [gid])).rejects.toThrow(/row-level security/)
    })

    it('custom questions are asked first when the couple plays', async () => {
      const gid = await gameId(db, 'memory-lane')
      const { room_id, code } = await alice.rpc('create_room', { p_game_id: gid, p_mode: 'ldr', p_settings: { rounds: 3 } })
      await bob.rpc('join_room', { p_code: code })
      await bob.rpc('set_ready', { p_room_id: room_id, p_ready: true })
      await alice.rpc('start_game', { p_room_id: room_id })
      const s = await alice.rpc('get_room_state', { p_room_id: room_id })
      expect(s.rounds[0].question.prompt).toMatch(/Which cafe/)
      expect(s.rounds[0].question.is_custom).toBe(true)
    })
  })

  describe('favorites, notifications, settings, reports', () => {
    it('favorites are private to their owner', async () => {
      const gid = await gameId(db, 'would-you-rather')
      await alice.q(`insert into pairplay.user_favorites (user_id, game_id) values ($1, $2)`, [alice.uid, gid])
      expect(await bob.q(`select 1 from pairplay.user_favorites`)).toHaveLength(0)
      await expect(alice.q(`insert into pairplay.user_favorites (user_id, game_id) values ($1, $2)`, [alice.uid, gid])).rejects.toThrow(/duplicate/)
      await expect(bob.q(`insert into pairplay.user_favorites (user_id, game_id) values ($1, $2)`, [alice.uid, gid])).rejects.toThrow(/row-level security/)
    })

    it('notifications are private and cannot be forged by clients', async () => {
      expect((await bob.q(`select kind from pairplay.notifications`)).length).toBeGreaterThan(0)       // note + daily + pairing
      expect(await eve.q(`select 1 from pairplay.notifications`)).toHaveLength(0)
      await expect(eve.q(`insert into pairplay.notifications (user_id, kind, title) values ($1, 'x', 'forged')`, [bob.uid])).rejects.toThrow(/permission denied/)
      await bob.q(`update pairplay.notifications set read_at = now() where read_at is null`)
      await expect(bob.q(`update pairplay.notifications set title = 'edited'`)).rejects.toThrow(/permission denied/)
    })

    it('respects notification preferences', async () => {
      await cara.q(`update pairplay.user_settings set notify_love_notes = false where user_id = auth.uid()`)
      await dan.rpc('send_love_note', { p_body: 'hi Cara' })
      expect((await cara.q(`select 1 from pairplay.notifications where kind = 'love_note'`))).toHaveLength(0)
      await expect(cara.q(`update pairplay.user_settings set user_id = $1`, [alice.uid])).rejects.toThrow(/permission denied/)
    })

    it('reports can be filed by anyone but read only by reporter and admins', async () => {
      await eve.q(`insert into pairplay.reports (reporter_id, target_type, reason) values ($1, 'question', 'Inappropriate')`, [eve.uid])
      expect(await eve.q(`select 1 from pairplay.reports`)).toHaveLength(1)
      expect(await alice.q(`select 1 from pairplay.reports`)).toHaveLength(0)
      await expect(alice.q(`insert into pairplay.reports (reporter_id, target_type, reason) values ($1, 'bug', 'x')`, [eve.uid])).rejects.toThrow(/row-level security/)
      const admin = client(db, adminId)
      expect(await admin.q(`select 1 from pairplay.reports`)).toHaveLength(1)
    })
  })

  describe('admin', () => {
    it('admins can manage content, others cannot', async () => {
      const admin = client(db, adminId)
      const [g] = await admin.q(`update pairplay.games set is_active = false where slug = 'deep-talk' returning slug`)
      expect(g.slug).toBe('deep-talk')
      expect(await eve.q(`select 1 from pairplay.games where slug = 'deep-talk'`)).toHaveLength(0)       // disabled content disappears
      await admin.q(`update pairplay.games set is_active = true where slug = 'deep-talk'`)
      const stats = await admin.rpc('admin_stats')
      expect(stats.users).toBeGreaterThanOrEqual(6)
      await expect(eve.q(`insert into pairplay.game_categories (slug, name) values ('x', 'x')`)).rejects.toThrow(/row-level security/)
      await expect(eve.q(`insert into pairplay.daily_questions (question) values ('Is this allowed?')`)).rejects.toThrow(/row-level security/)
    })
  })

  describe('internal functions are not callable from the API', () => {
    it('blocks private helpers and the service-only deletion hook', async () => {
      await expect(alice.q(`select pairplay_private.award($1, $1, 100, true)`, [coupleA])).rejects.toThrow(/permission denied/)
      await expect(alice.q(`select pairplay_private.notify($1, 'x', 'y')`, [bob.uid])).rejects.toThrow(/permission denied/)
      await expect(alice.rpc('admin_prepare_account_deletion', { p_user: bob.uid })).rejects.toThrow(/permission denied/)
    })
  })

  describe('unlinking', () => {
    it('archives shared data out of reach, or erases it on request', async () => {
      await cara.rpc('unlink_couple', { p_erase_shared: false })
      expect(await dan.q(`select 1 from pairplay.love_notes`)).toHaveLength(0)       // archived: no longer reachable
      const kept = await db.query(`select count(*)::int n from pairplay.love_notes where couple_id = $1`, [coupleB])
      expect(kept.rows[0].n).toBe(1)
      await alice.rpc('unlink_couple', { p_erase_shared: true })
      const gone = await db.query(`select (select count(*) from pairplay.love_notes where couple_id = $1)::int notes, (select count(*) from pairplay.daily_responses where couple_id = $1)::int daily`, [coupleA])
      expect(gone.rows[0]).toEqual({ notes: 0, daily: 0 })
    })
  })
})
