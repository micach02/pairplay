import { describe, it, expect, beforeAll } from 'vitest'
import { createDb, createUser, client, pairUsers, gameId } from './harness.js'

describe('multiplayer game engine', () => {
  let db, alice, bob, eve, ids = {}

  const state = (c, roomId) => c.rpc('get_room_state', { p_room_id: roomId })
  const current = (s) => s.rounds.find((r) => r.round_no === s.room.current_round)
  const me = (s, c) => s.players.find((p) => p.controller_id === c.uid)

  async function newLdrRoom(slug, settings = {}) {
    const { room_id, code } = await alice.rpc('create_room', { p_game_id: ids[slug], p_mode: 'ldr', p_settings: settings })
    const j = await bob.rpc('join_room', { p_code: code })
    expect(j.ok).toBe(true)
    await bob.rpc('set_ready', { p_room_id: room_id, p_ready: true })
    await alice.rpc('start_game', { p_room_id: room_id })
    return { room_id, code }
  }
  const pick = (round, i = 0) => round.question.options[i].id

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Alice'))
    bob = client(db, await createUser(db, 'Bob'))
    eve = client(db, await createUser(db, 'Eve'))
    await pairUsers(alice, bob)
    for (const slug of ['would-you-rather', 'couple-trivia', 'truth-or-dare', 'guess-my-answer', 'who-knows-who-better',
      'memory-lane', 'deep-talk', 'love-language-quiz', 'this-or-that', 'couple-challenges']) ids[slug] = await gameId(db, slug)
  })

  describe('room lifecycle & access control', () => {
    it('only a connected couple can create an LDR room', async () => {
      await expect(eve.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })).rejects.toThrow('couple_required')
    })

    it('a stranger cannot join a couple room or read its state', async () => {
      const { room_id, code } = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })
      expect(await eve.rpc('join_room', { p_code: code })).toMatchObject({ ok: false, error: 'not_authorized' })
      await expect(state(eve, room_id)).rejects.toThrow('not_authorized')
      expect(await eve.q(`select 1 from pairplay.game_rooms where id = $1`, [room_id])).toHaveLength(0)
      expect(await eve.q(`select 1 from pairplay.game_players where room_id = $1`, [room_id])).toHaveLength(0)
    })

    it('rejects unknown codes and cannot create a room for a challenges-only game', async () => {
      expect(await bob.rpc('join_room', { p_code: 'NOPE00' })).toMatchObject({ ok: false, error: 'invalid_code' })
      await expect(alice.rpc('create_room', { p_game_id: ids['couple-challenges'], p_mode: 'ldr' })).rejects.toThrow('invalid_game')
    })

    it('only the host can start, and only with a partner who is ready', async () => {
      const { room_id, code } = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })
      await expect(alice.rpc('start_game', { p_room_id: room_id })).rejects.toThrow('waiting_for_partner')
      await bob.rpc('join_room', { p_code: code })
      await expect(bob.rpc('start_game', { p_room_id: room_id })).rejects.toThrow('not_authorized')
      await expect(alice.rpc('start_game', { p_room_id: room_id })).rejects.toThrow('players_not_ready')
      await bob.rpc('set_ready', { p_room_id: room_id, p_ready: true })
      expect(await alice.rpc('start_game', { p_room_id: room_id })).toMatchObject({ status: 'started' })
      // repeated start is idempotent
      expect(await alice.rpc('start_game', { p_room_id: room_id })).toMatchObject({ status: 'already_started' })
    })

    it('joining is idempotent for a seated player (reconnect) and the room can be full', async () => {
      const { room_id, code } = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })
      expect((await bob.rpc('join_room', { p_code: code })).ok).toBe(true)
      expect((await bob.rpc('join_room', { p_code: code })).ok).toBe(true)
      expect((await alice.rpc('join_room', { p_code: code })).ok).toBe(true)
      const s = await state(bob, room_id)
      expect(s.players).toHaveLength(2)
    })

    it('expired rooms are rejected', async () => {
      const { room_id, code } = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })
      await db.query(`update pairplay.game_rooms set expires_at = now() - interval '1 minute' where id = $1`, [room_id])
      expect(await bob.rpc('join_room', { p_code: code })).toMatchObject({ ok: false, error: 'expired' })
      const s = await state(alice, room_id)
      expect(s.room.status).toBe('expired')
      await expect(alice.rpc('start_game', { p_room_id: room_id })).rejects.toThrow('invalid_state')
    })

    it('host can cancel; non-host leaving a waiting room frees the seat', async () => {
      const a = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'ldr' })
      await bob.rpc('join_room', { p_code: a.code })
      await bob.rpc('leave_room', { p_room_id: a.room_id })
      expect((await state(alice, a.room_id)).players).toHaveLength(1)
      await expect(bob.rpc('cancel_room', { p_room_id: a.room_id })).rejects.toThrow()
      await alice.rpc('cancel_room', { p_room_id: a.room_id })
      expect((await state(alice, a.room_id)).room.status).toBe('abandoned')
    })
  })

  describe('Would You Rather (match_choice)', () => {
    it('hides answers until both submit, reveals, scores matches, and completes', async () => {
      const { room_id } = await newLdrRoom('would-you-rather', { rounds: 3 })
      let sa = await state(alice, room_id)
      expect(sa.room).toMatchObject({ status: 'in_progress', current_round: 1, total_rounds: 3 })
      const r1 = current(sa)
      expect(r1.status).toBe('active')
      // both receive the SAME question
      const sb0 = await state(bob, room_id)
      expect(current(sb0).question.id).toBe(r1.question.id)

      // Alice answers; Bob must not see it, and Alice's direct table read of Bob's answer is empty
      const pa = me(sa, alice), pb = me(sb0, bob)
      expect(await alice.rpc('submit_answer', { p_round_id: r1.id, p_player_id: pa.id, p_option_id: pick(r1, 0) })).toMatchObject({ status: 'waiting' })
      const sbHidden = await state(bob, room_id)
      expect(current(sbHidden).answers).toEqual([])
      expect(current(sbHidden).mine).toEqual([])
      expect(current(sbHidden).answered).toEqual([pa.id])
      expect(await bob.q(`select * from pairplay.game_answers where round_id = $1`, [r1.id])).toHaveLength(0)

      // duplicate submission (even with a different option) is a no-op
      expect(await alice.rpc('submit_answer', { p_round_id: r1.id, p_player_id: pa.id, p_option_id: pick(r1, 1) })).toMatchObject({ status: 'already_answered' })
      // a player cannot answer for the other seat
      await expect(alice.rpc('submit_answer', { p_round_id: r1.id, p_player_id: pb.id, p_option_id: pick(r1, 0) })).rejects.toThrow('not_authorized')
      // invalid option / foreign option
      await expect(bob.rpc('submit_answer', { p_round_id: r1.id, p_player_id: pb.id, p_option_id: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow('invalid_option')

      // Bob picks the same -> reveal + match
      expect(await bob.rpc('submit_answer', { p_round_id: r1.id, p_player_id: pb.id, p_option_id: pick(r1, 0) })).toMatchObject({ status: 'revealed' })
      sa = await state(alice, room_id)
      expect(current(sa)).toMatchObject({ status: 'revealed', matched: true })
      expect(current(sa).answers).toHaveLength(2)
      expect(sa.scores.map((s) => s.points)).toEqual([r1.question.points, r1.question.points])

      // advance is idempotent / race-safe
      expect(await alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })).toMatchObject({ status: 'advanced', round_no: 2 })
      expect(await bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })).toMatchObject({ status: 'noop' })

      // round 2: mismatch -> no points
      sa = await state(alice, room_id)
      const r2 = current(sa)
      await alice.rpc('submit_answer', { p_round_id: r2.id, p_player_id: pa.id, p_option_id: pick(r2, 0) })
      await bob.rpc('submit_answer', { p_round_id: r2.id, p_player_id: pb.id, p_option_id: pick(r2, 1) })
      sa = await state(alice, room_id)
      expect(current(sa).matched).toBe(false)
      expect(sa.scores[0].points).toBe(r1.question.points)
      await bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 2 })

      // round 3 then completion
      sa = await state(alice, room_id)
      const r3 = current(sa)
      await alice.rpc('submit_answer', { p_round_id: r3.id, p_player_id: pa.id, p_option_id: pick(r3, 1) })
      await bob.rpc('submit_answer', { p_round_id: r3.id, p_player_id: pb.id, p_option_id: pick(r3, 1) })
      expect(await alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 3 })).toMatchObject({ status: 'completed' })
      sa = await state(bob, room_id)
      expect(sa.room.status).toBe('completed')
      expect(sa.rounds).toHaveLength(3)
      expect(sa.scores.map((s) => s.points)).toEqual([r1.question.points + r3.question.points, r1.question.points + r3.question.points])
      // answers can't be changed after completion
      await expect(alice.rpc('submit_answer', { p_round_id: r3.id, p_player_id: pa.id, p_option_id: pick(r3, 0) })).resolves.toMatchObject({ status: 'already_answered' })
      // stats + history reflect it
      const hist = await alice.rpc('my_game_history', { p_limit: 5 })
      expect(hist[0].game.slug).toBe('would-you-rather')
    })

    it('cannot advance before the round is finished', async () => {
      const { room_id } = await newLdrRoom('would-you-rather', { rounds: 3 })
      await expect(alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })).rejects.toThrow('round_not_finished')
    })

    it('skipping is free: no points, answers stay hidden, game moves on', async () => {
      const { room_id } = await newLdrRoom('would-you-rather', { rounds: 3 })
      let s = await state(alice, room_id)
      const r = current(s)
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 0) })
      expect(await bob.rpc('skip_round', { p_round_id: r.id })).toMatchObject({ status: 'skipped' })
      s = await state(bob, room_id)
      expect(current(s).status).toBe('skipped')
      expect(current(s).answers).toEqual([])
      expect(s.scores.every((x) => x.points === 0)).toBe(true)
      await expect(alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 1) })).resolves.toMatchObject({ status: 'already_answered' })
      expect(await bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })).toMatchObject({ status: 'advanced' })
    })
  })

  describe('Couple Trivia (server-side scoring, timer)', () => {
    it('scores correct answers only, keys never leak before the reveal', async () => {
      const { room_id } = await newLdrRoom('couple-trivia', { rounds: 3, timer: 30 })
      let s = await state(alice, room_id)
      const r = current(s)
      expect(r.deadline_at).toBeTruthy()
      expect(r.key).toBeNull()
      expect(JSON.stringify(r.question)).not.toMatch(/correct/)
      // the client can't read keys directly either
      expect(await alice.q(`select * from pairplay.game_question_keys where question_id = $1`, [r.question.id])).toHaveLength(0)

      const correct = (await db.query(`select correct_option_id from pairplay.game_question_keys where question_id = $1`, [r.question.id])).rows[0].correct_option_id
      const wrong = r.question.options.find((o) => o.id !== correct).id
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: correct })
      await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_option_id: wrong })
      s = await state(alice, room_id)
      const pts = Object.fromEntries(s.scores.map((x) => [x.player_id, x.points]))
      expect(pts[me(s, alice).id]).toBe(r.question.points)
      expect(pts[me(s, bob).id]).toBe(0)
      expect(current(s).key.correct_option_id).toBe(correct)
    })

    it('resolve_timeout reveals with partial answers only after the deadline', async () => {
      const { room_id } = await newLdrRoom('couple-trivia', { rounds: 3, timer: 30 })
      let s = await state(alice, room_id)
      const r = current(s)
      const correct = (await db.query(`select correct_option_id from pairplay.game_question_keys where question_id = $1`, [r.question.id])).rows[0].correct_option_id
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: correct })
      expect(await bob.rpc('resolve_timeout', { p_round_id: r.id })).toMatchObject({ status: 'not_yet' })
      await db.query(`update pairplay.game_rounds set deadline_at = now() - interval '5 seconds' where id = $1`, [r.id])
      // late answers are refused
      await expect(bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_option_id: correct })).rejects.toThrow('time_up')
      expect(await bob.rpc('resolve_timeout', { p_round_id: r.id })).toMatchObject({ status: 'revealed' })
      s = await state(bob, room_id)
      expect(current(s).status).toBe('revealed')
      expect(current(s).answers).toHaveLength(1)
      expect(s.scores.find((x) => x.player_id === me(s, alice).id).points).toBe(r.question.points)
      // calling again is a no-op
      expect(await alice.rpc('resolve_timeout', { p_round_id: r.id })).toMatchObject({ status: 'noop' })
    })
  })

  describe('Who Knows Who Better / Guess My Answer (guess_subject)', () => {
    it('free text: the SUBJECT judges, only a correct guess scores the guesser', async () => {
      const { room_id } = await newLdrRoom('who-knows-who-better', { rounds: 4, category: 'food' })
      let s = await state(alice, room_id)
      const r = current(s)
      expect(r.subject_player_id).toBe(me(s, alice).id)
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: 'Tacos' })
      await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_text: 'tacos!' })
      s = await state(bob, room_id)
      expect(current(s)).toMatchObject({ status: 'revealed', needs_judge: true, matched: null })
      expect(current(s).answers.map((a) => a.answer_text).sort()).toEqual(['Tacos', 'tacos!'])
      // can't advance before the judgement
      await expect(bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })).rejects.toThrow('judgement_required')
      // the guesser can't judge their own guess
      await expect(bob.rpc('judge_round', { p_round_id: r.id, p_matched: true })).rejects.toThrow('not_authorized')
      await alice.rpc('judge_round', { p_round_id: r.id, p_matched: true })
      expect(await alice.rpc('judge_round', { p_round_id: r.id, p_matched: false })).toMatchObject({ status: 'already_judged' })
      s = await state(alice, room_id)
      const pts = Object.fromEntries(s.scores.map((x) => [x.player_id, x.points]))
      expect(pts[me(s, bob).id]).toBe(r.question.points)       // guesser scored
      expect(pts[me(s, alice).id]).toBe(0)                      // subject did not
      // round 2: subject switches to Bob
      await alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })
      s = await state(bob, room_id)
      expect(current(s).subject_player_id).toBe(me(s, bob).id)
    })

    it('sequential game: the guesser must wait for the subject', async () => {
      const { room_id } = await newLdrRoom('guess-my-answer', { rounds: 3 })
      const s = await state(alice, room_id)
      const r = current(s)
      await expect(bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_text: 'a guess' })).rejects.toThrow('wait_for_subject')
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: 'Pineapple' })
      expect(await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_text: 'Pineapple' })).toMatchObject({ status: 'revealed' })
    })

    it('rejects empty and over-long text answers', async () => {
      const { room_id } = await newLdrRoom('who-knows-who-better', { rounds: 3, category: 'food' })
      const s = await state(alice, room_id)
      const r = current(s)
      await expect(alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: '   ' })).rejects.toThrow('invalid_answer')
      await expect(alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: 'x'.repeat(501) })).rejects.toThrow('invalid_answer')
    })

    it('choice questions are auto-matched with no judge', async () => {
      const { room_id } = await newLdrRoom('who-knows-who-better', { rounds: 3, category: 'this-or-that' })
      const s = await state(alice, room_id)
      const r = current(s)
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 2) })
      await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_option_id: pick(r, 2) })
      const s2 = await state(alice, room_id)
      expect(current(s2)).toMatchObject({ status: 'revealed', matched: true, needs_judge: false })
    })
  })

  describe('Memory Lane (compare_judge) & Deep Talk (open_share)', () => {
    it('either partner can judge a shared memory; both score when it matches', async () => {
      const { room_id } = await newLdrRoom('memory-lane', { rounds: 3 })
      let s = await state(alice, room_id)
      const r = current(s)
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: 'At the coffee shop' })
      await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_text: 'Coffee shop downtown' })
      await bob.rpc('judge_round', { p_round_id: r.id, p_matched: true })
      s = await state(alice, room_id)
      expect(s.scores.map((x) => x.points)).toEqual([r.question.points, r.question.points])
    })

    it('Deep Talk reveals both answers with no scoring', async () => {
      const { room_id } = await newLdrRoom('deep-talk', { rounds: 3 })
      let s = await state(alice, room_id)
      const r = current(s)
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_text: 'Feeling heard' })
      await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_text: 'Quality time' })
      s = await state(alice, room_id)
      expect(current(s).status).toBe('revealed')
      expect(s.scores.every((x) => x.points === 0)).toBe(true)
      await alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })
    })
  })

  describe('Truth or Dare (turn-based)', () => {
    it('enforces turns, lets players skip free, and awards completed dares', async () => {
      const { room_id } = await newLdrRoom('truth-or-dare', { rounds: 3 })
      let s = await state(alice, room_id)
      let r = current(s)
      expect(r).toMatchObject({ status: 'awaiting_pick', subject_player_id: me(s, alice).id, question: null })
      await expect(bob.rpc('td_pick', { p_round_id: r.id, p_kind: 'dare' })).rejects.toThrow('not_your_turn')
      expect(await alice.rpc('td_pick', { p_round_id: r.id, p_kind: 'dare' })).toMatchObject({ status: 'picked', kind: 'dare' })
      s = await state(bob, room_id)
      r = current(s)
      expect(r.status).toBe('active')
      expect(r.question.type).toBe('dare')
      await expect(bob.rpc('td_respond', { p_round_id: r.id, p_action: 'completed' })).rejects.toThrow('not_your_turn')
      await alice.rpc('td_respond', { p_round_id: r.id, p_action: 'completed' })
      s = await state(alice, room_id)
      expect(s.scores.find((x) => x.player_id === me(s, alice).id).points).toBe(r.question.points)

      await bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 1 })
      s = await state(bob, room_id)
      r = current(s)
      expect(r.subject_player_id).toBe(me(s, bob).id)       // turn switched
      await bob.rpc('td_pick', { p_round_id: r.id, p_kind: 'truth' })
      s = await state(bob, room_id); r = current(s)
      expect(r.question.type).toBe('truth')
      await bob.rpc('td_respond', { p_round_id: r.id, p_action: 'skipped' })    // free skip
      s = await state(bob, room_id)
      expect(current(s).td_result).toBe('skipped')
      expect(s.scores.find((x) => x.player_id === me(s, bob).id).points).toBe(0)
    })

    it('can skip before even choosing, and respects the difficulty setting', async () => {
      const { room_id } = await newLdrRoom('truth-or-dare', { rounds: 3, difficulty: 'easy' })
      let s = await state(alice, room_id)
      const r = current(s)
      await alice.rpc('td_pick', { p_round_id: r.id, p_kind: 'random' })
      s = await state(alice, room_id)
      expect(current(s).question.difficulty).toBe('easy')
      expect(await bob.rpc('skip_round', { p_round_id: r.id })).toMatchObject({ status: 'skipped' })
    })
  })

  describe('Love Language Quiz (profile_quiz)', () => {
    it('keeps every answer private until the quiz is complete', async () => {
      const { room_id } = await newLdrRoom('love-language-quiz', { rounds: 3 })
      let s = await state(alice, room_id)
      for (let n = 1; n <= 3; n++) {
        s = await state(alice, room_id)
        const r = current(s)
        await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 0) })
        await bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_option_id: pick(r, 1) })
        s = await state(alice, room_id)
        if (n < 3) {
          expect(current(s).status).toBe('revealed')
          expect(current(s).answers).toEqual([])            // not exposed mid-quiz
          expect(await bob.q(`select 1 from pairplay.game_answers where round_id = $1 and player_id <> $2`, [r.id, me(s, bob).id])).toHaveLength(0)
          await alice.rpc('advance_round', { p_room_id: room_id, p_from_round_no: n })
        }
      }
      await bob.rpc('advance_round', { p_room_id: room_id, p_from_round_no: 3 })
      s = await state(alice, room_id)
      expect(s.room.status).toBe('completed')
      expect(s.rounds.every((r) => r.answers.length === 2)).toBe(true)
      expect(s.rounds[0].question.options.every((o) => o.tag)).toBe(true)
    })
  })

  describe('Together mode (one device, no second account)', () => {
    it('lets the host answer for both seats and blocks everyone else', async () => {
      const { room_id } = await alice.rpc('create_room', { p_game_id: ids['would-you-rather'], p_mode: 'together', p_guest_name: 'Sam', p_settings: { rounds: 3 } })
      let s = await state(alice, room_id)
      expect(s.players.map((p) => [p.display_name, p.is_guest])).toEqual([['Alice', false], ['Sam', true]])
      await alice.rpc('start_game', { p_room_id: room_id })
      s = await state(alice, room_id)
      const r = current(s)
      const [p1, p2] = s.players
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: p1.id, p_option_id: pick(r, 0) })
      await alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: p2.id, p_option_id: pick(r, 0) })
      s = await state(alice, room_id)
      expect(current(s)).toMatchObject({ status: 'revealed', matched: true })
      // an outsider (even Bob, Alice's partner) can't touch a together room
      await expect(bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: p2.id, p_option_id: pick(r, 0) })).rejects.toThrow('not_authorized')
      expect(await bob.rpc('join_room', { p_code: s.room.code })).toMatchObject({ ok: false, error: 'not_authorized' })
      await expect(state(bob, room_id)).rejects.toThrow('not_authorized')
    })

    it('works without any couple at all', async () => {
      const { room_id } = await eve.rpc('create_room', { p_game_id: ids['this-or-that'], p_mode: 'together', p_settings: { rounds: 3 } })
      await eve.rpc('start_game', { p_room_id: room_id })
      const s = await state(eve, room_id)
      expect(s.room.status).toBe('in_progress')
      expect(s.players[1].display_name).toBe('Partner')
    })
  })

  describe('racing requests', () => {
    // NOTE: PGlite is single-connection, so this verifies the idempotency/uniqueness
    // logic under back-to-back dispatch. True parallel row-lock behaviour (FOR UPDATE)
    // needs a multi-connection Postgres and is covered by design, not by this test.
    it('simultaneously dispatched answers produce exactly one reveal and one score', async () => {
      const { room_id } = await newLdrRoom('would-you-rather', { rounds: 3 })
      const s = await state(alice, room_id)
      const r = current(s)
      const results = await Promise.all([
        alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 0) }),
        bob.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, bob).id, p_option_id: pick(r, 0) }),
        alice.rpc('submit_answer', { p_round_id: r.id, p_player_id: me(s, alice).id, p_option_id: pick(r, 1) }),
      ])
      expect(results.filter((x) => x.status === 'revealed')).toHaveLength(1)
      const s2 = await state(alice, room_id)
      expect(s2.scores.map((x) => x.points)).toEqual([r.question.points, r.question.points])
      const n = await db.query(`select count(*)::int c from pairplay.game_answers where round_id = $1`, [r.id])
      expect(n.rows[0].c).toBe(2)
    })
  })

  describe('stats', () => {
    it('reports games played and personal bests for the couple', async () => {
      const stats = await alice.rpc('get_couple_stats')
      expect(stats.games_played).toBeGreaterThanOrEqual(1)
      expect(Array.isArray(stats.favorite_categories)).toBe(true)
    })
  })
})
