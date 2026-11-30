import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client, pairUsers } from './harness.js'

describe('love notes: photos and replies (migration 15)', () => {
  let db, alice, bob, cara, dan, eve, couple, otherCouple

  /** what a real upload does: the file lands in the private bucket first (as the uploader) */
  const upload = async (who, folder, name) => {
    const p = `${folder}/notes/${name}.jpg`
    await who.q(`insert into storage.objects (bucket_id, name) values ('pairplay-memories', $1)`, [p])
    return p
  }

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
    eve = client(db, await createUser(db, 'Eve'))
    couple = await pairUsers(alice, bob)
    otherCouple = await pairUsers(cara, dan)
  })

  describe('photos', () => {
    it('sends a photo with no text, and a photo with a caption; the partner sees both', async () => {
      const p1 = await upload(alice, couple, 'one')
      const p2 = await upload(alice, couple, 'two')
      const a = await alice.rpc('send_love_note', { p_body: '', p_image_path: p1 })
      const b = await alice.rpc('send_love_note', { p_body: 'Look at this view', p_image_path: p2 })
      const seen = await bob.q(`select id, body, image_path from pairplay.love_notes where couple_id = $1 order by created_at, id`, [couple])
      expect(seen.map((n) => [n.body, n.image_path])).toEqual([['', p1], ['Look at this view', p2]])
      expect(a).not.toBe(b)
    })

    it('a note with no text and no photo is still refused (function and table)', async () => {
      await expect(alice.rpc('send_love_note', { p_body: '   ' })).rejects.toThrow('invalid_note')
      await expect(alice.rpc('send_love_note', { p_body: '' })).rejects.toThrow('invalid_note')
      await expect(db.query(`insert into pairplay.love_notes (couple_id, sender_id, body) values ($1, $2, '')`, [couple, alice.uid])).rejects.toThrow(/check constraint/)
      await expect(alice.rpc('send_love_note', { p_body: 'x'.repeat(5001), p_image_path: await upload(alice, couple, 'big') })).rejects.toThrow('invalid_note')
    })

    it('only a file in your own couple notes folder that really exists is accepted', async () => {
      const theirs = await upload(cara, otherCouple, 'theirs')
      await expect(alice.rpc('send_love_note', { p_body: 'x', p_image_path: theirs })).rejects.toThrow('invalid_image')                       // another couple's file
      await expect(alice.rpc('send_love_note', { p_body: 'x', p_image_path: `${couple}/notes/never-uploaded.jpg` })).rejects.toThrow('invalid_image')
      await expect(alice.rpc('send_love_note', { p_body: 'x', p_image_path: `${couple}/memories/${'a'.repeat(8)}.jpg` })).rejects.toThrow('invalid_image')   // wrong folder
      await expect(alice.rpc('send_love_note', { p_body: 'x', p_image_path: `${couple}/notes/../../${otherCouple}/notes/theirs.jpg` })).rejects.toThrow('invalid_image')
      await expect(alice.rpc('send_love_note', { p_body: 'x', p_image_path: `${couple}/notes/${'a'.repeat(200)}.jpg` })).rejects.toThrow('invalid_image')
      await expect(db.query(`insert into pairplay.love_notes (couple_id, sender_id, body, image_path) values ($1, $2, 'x', $3)`, [couple, alice.uid, '../evil'])).rejects.toThrow(/check constraint/)
    })

    it('a pending or missing couple cannot send photos either', async () => {
      const pia = client(db, await createUser(db, 'Pia'))
      await expect(eve.rpc('send_love_note', { p_body: '', p_image_path: 'x/notes/a.jpg' })).rejects.toThrow('not_in_couple')
      await pia.rpc('create_couple', { p_name: 'Just me' })
      await expect(pia.rpc('send_love_note', { p_body: '', p_image_path: 'x/notes/a.jpg' })).rejects.toThrow('partner_required')
    })

    it('tells the partner about a photo-only note with a photo title', async () => {
      await alice.rpc('send_love_note', { p_body: '', p_image_path: await upload(alice, couple, 'notify') })
      const titles = (await bob.q(`select title from pairplay.notifications where user_id = $1 order by created_at desc`, [bob.uid])).map((n) => n.title)
      expect(titles.some((t) => /New photo from/.test(t))).toBe(true)
    })

    it('the files themselves: the couple reads and uploads, strangers cannot, only the uploader deletes', async () => {
      const p = await upload(alice, couple, 'private')
      expect(await bob.q(`select 1 from storage.objects where name = $1`, [p])).toHaveLength(1)
      expect(await eve.q(`select 1 from storage.objects where name = $1`, [p])).toHaveLength(0)
      expect(await cara.q(`select 1 from storage.objects where name = $1`, [p])).toHaveLength(0)
      await expect(eve.q(`insert into storage.objects (bucket_id, name) values ('pairplay-memories', $1)`, [`${couple}/notes/planted.jpg`])).rejects.toThrow(/row-level security/)
      await bob.q(`delete from storage.objects where name = $1`, [p])                                  // not the owner: nothing deleted
      expect(await alice.q(`select 1 from storage.objects where name = $1`, [p])).toHaveLength(1)
      await alice.q(`delete from storage.objects where name = $1`, [p])
      expect(await alice.q(`select 1 from storage.objects where name = $1`, [p])).toHaveLength(0)
    })
  })

  describe('replies', () => {
    it('a reply points at an earlier note of the same couple', async () => {
      const first = await alice.rpc('send_love_note', { p_body: 'Dinner tonight?' })
      const reply = await bob.rpc('send_love_note', { p_body: 'Yes! Sinigang?', p_reply_to: first })
      expect((await alice.q(`select reply_to from pairplay.love_notes where id = $1`, [reply]))[0].reply_to).toBe(first)
    })

    it('cannot reply to a note of another couple or one that does not exist', async () => {
      const theirs = await cara.rpc('send_love_note', { p_body: 'private' })
      await expect(alice.rpc('send_love_note', { p_body: 'sneaky', p_reply_to: theirs })).rejects.toThrow('not_found')
      await expect(alice.rpc('send_love_note', { p_body: 'ghost', p_reply_to: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow('not_found')
    })

    it('deleting the original keeps the reply, which simply loses its quote', async () => {
      const first = await alice.rpc('send_love_note', { p_body: 'will be deleted' })
      const reply = await bob.rpc('send_love_note', { p_body: 'replying', p_reply_to: first })
      await alice.q(`delete from pairplay.love_notes where id = $1`, [first])
      expect((await bob.q(`select reply_to from pairplay.love_notes where id = $1`, [reply]))[0].reply_to).toBeNull()
    })
  })

  it('old one-argument calls keep working, and the function is not callable anonymously', async () => {
    expect(await alice.rpc('send_love_note', { p_body: 'plain old note' })).toBeTruthy()
    await expect(client(db, null).rpc('send_love_note', { p_body: 'hi' })).rejects.toThrow()
    expect((await db.query(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'pairplay' and p.proname = 'send_love_note'`)).rows[0].n).toBe(1)
  })

  it('the migration is idempotent and keeps existing notes', async () => {
    const before = (await db.query(`select count(*)::int n from pairplay.love_notes`)).rows[0].n
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20240101000015_notes_photos_replies.sql'), 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    expect((await db.query(`select count(*)::int n from pairplay.love_notes`)).rows[0].n).toBe(before)
    expect(await alice.rpc('send_love_note', { p_body: 'still works after a re-run' })).toBeTruthy()
  })
})
