import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

const letter = (n) => ('I love you more every day. ').repeat(Math.ceil(n / 27)).slice(0, n)

describe('longer messages (migration 11)', () => {
  let db, alice, bob, couple, anytime

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    couple = await pairUsers(alice, bob)
    anytime = (await db.query(`select id from pairplay.challenges where kind = 'anytime' and couple_id is null and is_active order by title limit 1`)).rows[0].id
  })

  it('love notes accept a full letter, up to 5,000 characters, stored and shown untouched', async () => {
    const long = letter(3000)
    await alice.rpc('send_love_note', { p_body: long })
    const got = await bob.q(`select body from pairplay.love_notes where char_length(body) = 3000`)
    expect(got).toHaveLength(1)
    expect(got[0].body).toBe(long)

    // exactly at the limit still works
    await alice.rpc('send_love_note', { p_body: 'x'.repeat(5000) })
    expect((await bob.q(`select 1 from pairplay.love_notes where char_length(body) = 5000`))).toHaveLength(1)
  })

  it('and a note over 5,000 characters, or an empty one, is still refused', async () => {
    await expect(alice.rpc('send_love_note', { p_body: 'x'.repeat(5001) })).rejects.toThrow('invalid_note')
    await expect(alice.rpc('send_love_note', { p_body: '   ' })).rejects.toThrow('invalid_note')
    // the database itself enforces it too, not just the function
    await expect(db.query(`insert into pairplay.love_notes (couple_id, sender_id, body) values ($1, $2, $3)`, [couple, alice.uid, 'x'.repeat(5001)])).rejects.toThrow(/check constraint/)
  })

  it('a challenge can be completed with a long message (up to 2,000 characters), shown in history', async () => {
    const long = letter(1800)
    expect(await alice.rpc('complete_challenge', { p_challenge_id: anytime, p_note: long })).toMatchObject({ status: 'completed' })
    const s = await bob.rpc('get_challenges_state')
    const h = s.history.find((x) => x.mine === false)
    expect(h.note).toBe(long)
  })

  it('over-long challenge messages are trimmed to 2,000 instead of failing the completion', async () => {
    await expect(db.query(`insert into pairplay.challenge_completions (challenge_id, couple_id, user_id, period_key, note, points) values ($1, $2, $3, 'x', $4, 0)`,
      [anytime, couple, bob.uid, 'y'.repeat(2001)])).rejects.toThrow(/check constraint/)
    expect(await bob.rpc('complete_challenge', { p_challenge_id: anytime, p_note: letter(2600) })).toMatchObject({ status: 'completed' })
    const r = await db.query(`select char_length(note) n from pairplay.challenge_completions where user_id = $1 and challenge_id = $2`, [bob.uid, anytime])
    expect(r.rows[0].n).toBe(2000)
  })

  it('keeps the earlier protections: a pending couple still can not write notes', async () => {
    const x = client(db, await createUser(db, 'Xia'))
    await x.rpc('create_couple', { p_name: 'Solo' })
    await expect(x.rpc('send_love_note', { p_body: letter(3000) })).rejects.toThrow(/partner_required/)
  })

  it('is idempotent: re-running the migration changes nothing', async () => {
    const before = (await db.query(`select count(*)::int n from pairplay.love_notes`)).rows[0].n
    await db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000011_longer_messages.sql'), 'utf8'))
    expect((await db.query(`select count(*)::int n from pairplay.love_notes`)).rows[0].n).toBe(before)
    const c = await db.query(`select conname from pg_constraint where conrelid = 'pairplay.love_notes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%body%'`)
    expect(c.rows.map((r) => r.conname)).toEqual(['love_notes_body_length'])           // the old 1,000 limit is gone, not stacked
  })
})
