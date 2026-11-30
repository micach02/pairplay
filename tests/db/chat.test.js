import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers, gameId } from './harness.js'

describe('in-game chat (migration 13)', () => {
  let db, alice, bob, eve, cara, dan, wyr, room

  const newRoom = async (host = alice, guest = bob) => {
    const r = await host.rpc('create_room', { p_game_id: wyr, p_mode: 'ldr' })
    await guest.rpc('join_room', { p_code: r.code })
    return r.room_id
  }

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    eve = client(db, await createUser(db, 'Eve'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
    await pairUsers(alice, bob)
    await pairUsers(cara, dan)
    wyr = await gameId(db, 'would-you-rather')
    room = await newRoom()
  })

  it('both players can send and read, in order, from the waiting room onwards', async () => {
    const a = await alice.rpc('send_room_message', { p_room_id: room, p_body: '  Good luck! 🍀  ' })
    expect(a).toMatchObject({ sender_id: alice.uid, body: 'Good luck! 🍀' })               // trimmed
    await bob.rpc('send_room_message', { p_room_id: room, p_body: 'You too!' })
    const fromBob = await bob.rpc('list_room_messages', { p_room_id: room })
    const fromAlice = await alice.rpc('list_room_messages', { p_room_id: room })
    expect(fromBob.map((m) => m.body)).toEqual(['Good luck! 🍀', 'You too!'])
    expect(fromAlice).toEqual(fromBob)
    expect(fromBob.map((m) => m.sender_id)).toEqual([alice.uid, bob.uid])
  })

  it('works while the game is running and after it ends', async () => {
    await bob.rpc('set_ready', { p_room_id: room, p_ready: true })
    await alice.rpc('start_game', { p_room_id: room })
    await alice.rpc('send_room_message', { p_room_id: room, p_body: 'Your turn!' })
    await db.query(`update pairplay.game_rooms set status = 'completed' where id = $1`, [room])
    await bob.rpc('send_room_message', { p_room_id: room, p_body: 'gg' })
    expect((await alice.rpc('list_room_messages', { p_room_id: room })).at(-1).body).toBe('gg')
  })

  it('nobody outside the room can read or send: not a stranger, not another couple', async () => {
    for (const outsider of [eve, cara]) {
      await expect(outsider.rpc('send_room_message', { p_room_id: room, p_body: 'hi' })).rejects.toThrow('not_authorized')
      await expect(outsider.rpc('list_room_messages', { p_room_id: room })).rejects.toThrow('not_authorized')
      expect(await outsider.q(`select 1 from pairplay.room_messages where room_id = $1`, [room])).toHaveLength(0)
    }
  })

  it('messages cannot be written, edited or deleted directly, only through the function', async () => {
    await expect(alice.q(`insert into pairplay.room_messages (room_id, sender_id, body) values ($1, $2, 'sneaky')`, [room, alice.uid])).rejects.toThrow(/permission denied/)
    await expect(alice.q(`update pairplay.room_messages set body = 'edited' where room_id = $1`, [room])).rejects.toThrow(/permission denied/)
    await expect(alice.q(`delete from pairplay.room_messages where room_id = $1`, [room])).rejects.toThrow(/permission denied/)
  })

  it('refuses empty and over-long messages (and the table itself enforces the length)', async () => {
    const r2 = await newRoom()
    for (const body of ['', '   ', null]) await expect(alice.rpc('send_room_message', { p_room_id: r2, p_body: body })).rejects.toThrow('invalid_message')
    await expect(alice.rpc('send_room_message', { p_room_id: r2, p_body: 'x'.repeat(501) })).rejects.toThrow('invalid_message')
    await alice.rpc('send_room_message', { p_room_id: r2, p_body: 'x'.repeat(500) })                    // exactly at the limit is fine
    await expect(db.query(`insert into pairplay.room_messages (room_id, sender_id, body) values ($1, $2, $3)`, [r2, alice.uid, 'x'.repeat(501)])).rejects.toThrow(/check constraint/)
  })

  it('rate-limits a flood (30 messages a minute)', async () => {
    const r3 = await newRoom(cara, dan)
    for (let i = 0; i < 30; i++) await cara.rpc('send_room_message', { p_room_id: r3, p_body: `m${i}` })
    await expect(cara.rpc('send_room_message', { p_room_id: r3, p_body: 'one too many' })).rejects.toThrow('rate_limited')
    await dan.rpc('send_room_message', { p_room_id: r3, p_body: 'but the other player is not limited' })     // limits are per sender
  })

  it('Together mode (one shared phone) has no chat, and closed rooms accept nothing new', async () => {
    const t = await bob.rpc('create_room', { p_game_id: wyr, p_mode: 'together', p_guest_name: 'Sam' })
    await expect(bob.rpc('send_room_message', { p_room_id: t.room_id, p_body: 'hello?' })).rejects.toThrow('chat_unavailable')

    const r4 = await newRoom(alice, bob)
    await alice.rpc('send_room_message', { p_room_id: r4, p_body: 'before' })
    await alice.rpc('cancel_room', { p_room_id: r4 })
    await expect(bob.rpc('send_room_message', { p_room_id: r4, p_body: 'after' })).rejects.toThrow('room_closed')
    expect((await bob.rpc('list_room_messages', { p_room_id: r4 })).map((m) => m.body)).toEqual(['before'])   // history stays readable to the players
  })

  it('list returns the latest messages, capped, still oldest-first', async () => {
    const r5 = await newRoom(alice, bob)
    for (let i = 0; i < 6; i++) await db.query(`insert into pairplay.room_messages (room_id, sender_id, body, created_at) values ($1, $2, $3, now() + ($4 || ' seconds')::interval)`, [r5, alice.uid, `n${i}`, String(i)])
    expect((await alice.rpc('list_room_messages', { p_room_id: r5, p_limit: 3 })).map((m) => m.body)).toEqual(['n3', 'n4', 'n5'])
  })

  it('anonymous callers have no access, and messages disappear with their room', async () => {
    const anon = client(db, null)
    await expect(anon.rpc('send_room_message', { p_room_id: room, p_body: 'hi' })).rejects.toThrow()
    const r6 = await newRoom(alice, bob)
    await alice.rpc('send_room_message', { p_room_id: r6, p_body: 'bye' })
    await db.query(`delete from pairplay.game_rooms where id = $1`, [r6])
    expect((await db.query(`select count(*)::int as n from pairplay.room_messages where room_id = $1`, [r6])).rows[0].n).toBe(0)
  })

  it('the migration is idempotent and keeps the messages', async () => {
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000013_room_chat.sql'), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    expect((await alice.rpc('list_room_messages', { p_room_id: room })).length).toBeGreaterThanOrEqual(3)
  })
})
