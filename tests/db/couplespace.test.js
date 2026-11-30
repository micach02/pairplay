import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

describe('couple space extras (migration 14)', () => {
  let db, alice, bob, cara, dan, eve, pending, coupleId

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
    eve = client(db, await createUser(db, 'Eve'))
    pending = client(db, await createUser(db, 'Pia'))
    coupleId = await pairUsers(alice, bob)
    await pairUsers(cara, dan)
    await pending.rpc('create_couple', { p_name: 'Just me' })
  })

  describe('motto and cover', () => {
    it('start with sensible defaults', async () => {
      const [c] = await alice.q(`select motto, cover from pairplay.couples where id = $1`, [coupleId])
      expect(c).toEqual({ motto: null, cover: 'sunset' })
    })

    it('either partner can set them, and the other sees the change', async () => {
      await alice.q(`update pairplay.couples set motto = 'Two hearts, one playground', cover = 'ocean' where id = $1`, [coupleId])
      await bob.q(`update pairplay.couples set cover = 'rose' where id = $1`, [coupleId])
      expect((await alice.q(`select motto, cover from pairplay.couples where id = $1`, [coupleId]))[0]).toEqual({ motto: 'Two hearts, one playground', cover: 'rose' })
    })

    it('refuses an unknown cover and a motto over 120 characters', async () => {
      await expect(alice.q(`update pairplay.couples set cover = 'neon' where id = $1`, [coupleId])).rejects.toThrow(/check constraint/)
      await expect(alice.q(`update pairplay.couples set motto = $2 where id = $1`, [coupleId, 'x'.repeat(121)])).rejects.toThrow(/check constraint/)
      await alice.q(`update pairplay.couples set motto = $2 where id = $1`, [coupleId, 'x'.repeat(120)])
    })

    it('another couple cannot change them, and protected columns stay protected', async () => {
      await cara.q(`update pairplay.couples set cover = 'forest' where id = $1`, [coupleId])
      expect((await alice.q(`select cover from pairplay.couples where id = $1`, [coupleId]))[0].cover).toBe('rose')
      await expect(alice.q(`update pairplay.couples set status = 'unlinked' where id = $1`, [coupleId])).rejects.toThrow(/permission denied/)
    })
  })

  describe('bucket list', () => {
    it('is locked until the partner has joined, and for people without a couple', async () => {
      await expect(pending.rpc('list_bucket_items')).rejects.toThrow('partner_required')
      await expect(pending.rpc('add_bucket_item', { p_title: 'Sneak in' })).rejects.toThrow('partner_required')
      await expect(eve.rpc('list_bucket_items')).rejects.toThrow('partner_required')
      await expect(client(db, null).rpc('list_bucket_items')).rejects.toThrow()
    })

    it('both partners add, see and tick items; ticking records who and when, unticking clears it', async () => {
      const a = await alice.rpc('add_bucket_item', { p_title: 'Watch the sunrise at Kawasan Falls' })
      const b = await bob.rpc('add_bucket_item', { p_title: '  Cook   sinigang  together ' })
      expect(b.title).toBe('Cook sinigang together')                                   // trimmed, spaces collapsed
      expect(a).toMatchObject({ done: false, created_by: alice.uid })

      expect((await bob.rpc('list_bucket_items')).map((i) => i.title)).toEqual(['Watch the sunrise at Kawasan Falls', 'Cook sinigang together'])

      const ticked = await bob.rpc('set_bucket_item_done', { p_id: a.id, p_done: true })
      expect(ticked).toMatchObject({ done: true, done_by: bob.uid })
      expect(ticked.done_at).not.toBeNull()
      // done items sink below the open ones
      expect((await alice.rpc('list_bucket_items')).map((i) => [i.title, i.done])).toEqual([['Cook sinigang together', false], ['Watch the sunrise at Kawasan Falls', true]])

      const un = await alice.rpc('set_bucket_item_done', { p_id: a.id, p_done: false })
      expect(un).toMatchObject({ done: false, done_at: null, done_by: null })
    })

    it('refuses empty, over-long and duplicate titles (case-insensitively)', async () => {
      for (const t of ['', '   ', null]) await expect(alice.rpc('add_bucket_item', { p_title: t })).rejects.toThrow('invalid_title')
      await expect(alice.rpc('add_bucket_item', { p_title: 'x'.repeat(121) })).rejects.toThrow('invalid_title')
      await expect(bob.rpc('add_bucket_item', { p_title: 'COOK SINIGANG TOGETHER' })).rejects.toThrow('already_listed')
    })

    it('is private to the couple: outsiders see nothing and cannot touch an item', async () => {
      const [item] = await alice.rpc('list_bucket_items')
      expect(await cara.q(`select 1 from pairplay.bucket_items where couple_id = $1`, [coupleId])).toHaveLength(0)
      expect(await eve.q(`select 1 from pairplay.bucket_items`)).toHaveLength(0)
      await expect(cara.rpc('set_bucket_item_done', { p_id: item.id, p_done: true })).rejects.toThrow('not_found')
      await expect(cara.rpc('delete_bucket_item', { p_id: item.id })).rejects.toThrow('not_found')
      expect((await cara.rpc('list_bucket_items'))).toEqual([])                         // their own (empty) list
    })

    it('cannot be written or edited directly, only through the functions', async () => {
      await expect(alice.q(`insert into pairplay.bucket_items (couple_id, title) values ($1, 'sneaky')`, [coupleId])).rejects.toThrow(/permission denied/)
      await expect(alice.q(`update pairplay.bucket_items set done = true where couple_id = $1`, [coupleId])).rejects.toThrow(/permission denied/)
      await expect(alice.q(`delete from pairplay.bucket_items where couple_id = $1`, [coupleId])).rejects.toThrow(/permission denied/)
    })

    it('either partner can remove an item; a missing one is not_found', async () => {
      const added = await bob.rpc('add_bucket_item', { p_title: 'Temporary idea' })
      await alice.rpc('delete_bucket_item', { p_id: added.id })
      await expect(alice.rpc('delete_bucket_item', { p_id: added.id })).rejects.toThrow('not_found')
    })

    it('is capped at 100 items and rate-limited against floods', async () => {
      await db.query(`insert into pairplay.bucket_items (couple_id, title) select $1, 'filler ' || g from generate_series(1, 100) g`, [coupleId])
      await expect(alice.rpc('add_bucket_item', { p_title: 'one more dream' })).rejects.toThrow('bucket_full')
      await db.query(`delete from pairplay.bucket_items where title like 'filler %'`)

      const lim = await dan.rpc('add_bucket_item', { p_title: 'first' })
      expect(lim.title).toBe('first')
      for (let i = 0; i < 30; i++) await cara.rpc('add_bucket_item', { p_title: `idea ${i}` })
      await expect(cara.rpc('add_bucket_item', { p_title: 'idea too many' })).rejects.toThrow('rate_limited')
    })

    it('"erase shared data" on unlink also erases the bucket list, and unlinking alone locks it away', async () => {
      await cara.rpc('unlink_couple', { p_erase_shared: false })
      await expect(cara.rpc('list_bucket_items')).rejects.toThrow('partner_required')
      expect((await db.query(`select count(*)::int n from pairplay.bucket_items`)).rows[0].n).toBeGreaterThan(0)   // archived, not erased

      await alice.rpc('unlink_couple', { p_erase_shared: true })
      expect((await db.query(`select count(*)::int n from pairplay.bucket_items where couple_id = $1`, [coupleId])).rows[0].n).toBe(0)
    })
  })

  it('the migration is idempotent and keeps what the couples already set', async () => {
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000014_couple_space_extras.sql'), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    expect((await db.query(`select cover from pairplay.couples where id = $1`, [coupleId])).rows[0].cover).toBe('rose')
  })
})
