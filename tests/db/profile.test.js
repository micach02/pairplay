import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

describe('profile extras (migration 12)', () => {
  let db, alice, bob, cara

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    cara = client(db, await createUser(db, 'Cara'))
    await pairUsers(alice, bob)
  })

  it('a new profile has sensible defaults', async () => {
    const [p] = await cara.q(`select birthday, love_language, status_emoji, status_text, status_updated_at, cover, facts from pairplay.profiles where id = auth.uid()`)
    expect(p).toMatchObject({ birthday: null, love_language: null, status_emoji: null, status_text: null, status_updated_at: null, cover: 'sunset', facts: {} })
  })

  it('you can fill in your own extras, and your partner (only) can read them', async () => {
    await alice.q(`update pairplay.profiles set birthday = '1996-03-03', love_language = 'time', cover = 'ocean',
                     facts = '{"fav_food":"Sinigang","dream_date":"Sunset picnic"}'::jsonb where id = auth.uid()`)
    const seen = await bob.q(`select to_char(birthday, 'YYYY-MM-DD') as birthday, love_language, cover, facts from pairplay.profiles where id = $1`, [alice.uid])
    expect(seen).toEqual([{ birthday: '1996-03-03', love_language: 'time', cover: 'ocean', facts: { fav_food: 'Sinigang', dream_date: 'Sunset picnic' } }])
    expect(await cara.q(`select 1 from pairplay.profiles where id = $1`, [alice.uid])).toHaveLength(0)        // a stranger sees nothing
  })

  it('nobody can edit someone else\'s extras', async () => {
    await cara.q(`update pairplay.profiles set cover = 'rose', love_language = 'gifts' where id = $1`, [alice.uid])
    expect((await alice.q(`select cover, love_language from pairplay.profiles where id = auth.uid()`))[0]).toEqual({ cover: 'ocean', love_language: 'time' })
  })

  it('refuses an unknown love language or cover, an over-long mood, and bad facts', async () => {
    await expect(alice.q(`update pairplay.profiles set love_language = 'money' where id = auth.uid()`)).rejects.toThrow(/check constraint/)
    await expect(alice.q(`update pairplay.profiles set cover = 'neon' where id = auth.uid()`)).rejects.toThrow(/check constraint/)
    await expect(alice.q(`update pairplay.profiles set status_text = $1 where id = auth.uid()`, ['x'.repeat(81)])).rejects.toThrow(/check constraint/)
    await expect(alice.q(`update pairplay.profiles set facts = '{"secret_key":"x"}'::jsonb where id = auth.uid()`)).rejects.toThrow(/invalid_facts/)
    await expect(alice.q(`update pairplay.profiles set facts = '{"fav_food":123}'::jsonb where id = auth.uid()`)).rejects.toThrow(/invalid_facts/)
    await expect(alice.q(`update pairplay.profiles set facts = $1::jsonb where id = auth.uid()`, [JSON.stringify({ fav_food: 'x'.repeat(81) })])).rejects.toThrow(/invalid_facts/)
    await expect(alice.q(`update pairplay.profiles set facts = '[]'::jsonb where id = auth.uid()`)).rejects.toThrow(/invalid_facts/)
  })

  it('refuses a birthday in the future or before 1900', async () => {
    await expect(alice.q(`update pairplay.profiles set birthday = current_date + 1 where id = auth.uid()`)).rejects.toThrow(/invalid_birthday/)
    await expect(alice.q(`update pairplay.profiles set birthday = '1850-01-01' where id = auth.uid()`)).rejects.toThrow(/invalid_birthday/)
    await alice.q(`update pairplay.profiles set birthday = current_date where id = auth.uid()`)                // today is fine
    await alice.q(`update pairplay.profiles set birthday = '1996-03-03' where id = auth.uid()`)
  })

  it('the mood stamps itself, stays put on unrelated edits, and clears with the mood', async () => {
    await alice.q(`update pairplay.profiles set status_emoji = '😴', status_text = 'Sleepy' where id = auth.uid()`)
    const [a] = await alice.q(`select status_updated_at from pairplay.profiles where id = auth.uid()`)
    expect(a.status_updated_at).not.toBeNull()

    const [before] = await alice.q(`select status_updated_at from pairplay.profiles where id = auth.uid()`)
    await alice.q(`update pairplay.profiles set bio = 'just a bio edit' where id = auth.uid()`)
    const [after] = await alice.q(`select status_updated_at from pairplay.profiles where id = auth.uid()`)
    expect(after.status_updated_at).toEqual(before.status_updated_at)                                          // untouched by an unrelated edit

    await alice.q(`update pairplay.profiles set status_emoji = null, status_text = null where id = auth.uid()`)
    expect((await alice.q(`select status_updated_at from pairplay.profiles where id = auth.uid()`))[0].status_updated_at).toBeNull()
  })

  it('the timestamp cannot be forged from the client', async () => {
    await expect(alice.q(`update pairplay.profiles set status_updated_at = now() where id = auth.uid()`)).rejects.toThrow(/permission denied/)
  })

  it('role and other protected columns are still locked', async () => {
    await expect(bob.q(`update pairplay.profiles set role = 'admin' where id = auth.uid()`)).rejects.toThrow(/permission denied/)
  })

  it('the migration is idempotent and keeps the data', async () => {
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000012_profile_extras.sql'), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    expect((await alice.q(`select love_language, cover from pairplay.profiles where id = auth.uid()`))[0]).toEqual({ love_language: 'time', cover: 'ocean' })
  })
})
