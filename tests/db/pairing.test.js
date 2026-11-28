import { describe, it, expect, beforeAll } from 'vitest'
import { createDb, createUser, client } from './harness.js'

describe('couple pairing', () => {
  let db, alice, bob, cara, dan

  beforeAll(async () => {
    db = await createDb({ seed: false })
    alice = client(db, await createUser(db, 'Alice'))
    bob = client(db, await createUser(db, 'Bob'))
    cara = client(db, await createUser(db, 'Cara'))
    dan = client(db, await createUser(db, 'Dan'))
  })

  it('creates a profile and settings automatically on sign-up', async () => {
    const [p] = await alice.q(`select display_name from pairplay.profiles where id = auth.uid()`)
    expect(p.display_name).toBe('Alice')
    const s = await alice.q(`select 1 from pairplay.user_settings where user_id = auth.uid()`)
    expect(s).toHaveLength(1)
  })

  it('lets a user create exactly one couple space', async () => {
    const id = await alice.rpc('create_couple', { p_name: 'Alice & Bob' })
    expect(id).toBeTruthy()
    await expect(alice.rpc('create_couple', { p_name: 'Second' })).rejects.toThrow('already_in_couple')
  })

  it('generates an unambiguous 8-char code that expires in ~48h', async () => {
    const inv = await alice.rpc('create_invitation')
    expect(inv.code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/)
    const ms = new Date(inv.expires_at).getTime() - Date.now()
    expect(ms).toBeGreaterThan(47 * 3600e3)
    expect(ms).toBeLessThan(49 * 3600e3)
  })

  it('regenerating revokes the previous pending code', async () => {
    const first = await alice.rpc('create_invitation')
    const second = await alice.rpc('create_invitation')
    expect(second.code).not.toBe(first.code)
    const res = await bob.rpc('accept_invitation', { p_code: first.code })
    expect(res).toMatchObject({ ok: false, error: 'invalid_code' })
  })

  it('rejects own invitation, unknown codes and expired codes', async () => {
    const inv = await alice.rpc('create_invitation')
    expect(await alice.rpc('accept_invitation', { p_code: inv.code })).toMatchObject({ ok: false, error: 'own_invitation' })
    expect(await bob.rpc('accept_invitation', { p_code: 'ZZZZZZZZ' })).toMatchObject({ ok: false, error: 'invalid_code' })

    await db.query(`update pairplay.couple_invitations set expires_at = now() - interval '1 minute' where code = $1`, [inv.code])
    expect(await bob.rpc('accept_invitation', { p_code: inv.code })).toMatchObject({ ok: false, error: 'expired' })
    expect(await bob.rpc('preview_invitation', { p_code: inv.code })).toMatchObject({ valid: false })
  })

  it('previews only the inviter name for a valid code and pairs on accept', async () => {
    const inv = await alice.rpc('create_invitation')
    const preview = await bob.rpc('preview_invitation', { p_code: ` ${inv.code.toLowerCase()} ` })
    expect(preview).toMatchObject({ valid: true, inviter_name: 'Alice' })

    const res = await bob.rpc('accept_invitation', { p_code: inv.code })
    expect(res.ok).toBe(true)
    const [c] = await alice.q(`select status from pairplay.couples where id = $1`, [res.couple_id])
    expect(c.status).toBe('active')
    // each partner can now see the other's profile
    const seen = await bob.q(`select display_name from pairplay.profiles where id = $1`, [alice.uid])
    expect(seen[0].display_name).toBe('Alice')
  })

  it('codes are single use and a third user cannot hijack a couple', async () => {
    const used = (await db.query(`select code from pairplay.couple_invitations where status = 'accepted' limit 1`)).rows[0].code
    expect(await cara.rpc('accept_invitation', { p_code: used })).toMatchObject({ ok: false, error: 'invalid_code' })
  })

  it('refuses to pair someone who already belongs to a couple', async () => {
    await cara.rpc('create_couple')
    const inv = await cara.rpc('create_invitation')
    expect(await alice.rpc('accept_invitation', { p_code: inv.code })).toMatchObject({ ok: false, error: 'already_in_couple' })
  })

  it('rate-limits code guessing even though guesses fail', async () => {
    let last
    for (let i = 0; i < 20; i++) last = await dan.rpc('accept_invitation', { p_code: 'AAAAAAA' + (i % 9 + 2) })
    expect(last).toMatchObject({ ok: false, error: 'rate_limited' })
  })

  it('unlinking releases both accounts and keeps personal data', async () => {
    await alice.rpc('unlink_couple', { p_erase_shared: false })
    expect(await alice.rpc('current_couple_id')).toBeNull()
    expect(await bob.rpc('current_couple_id')).toBeNull()
    const [p] = await alice.q(`select display_name from pairplay.profiles where id = auth.uid()`)
    expect(p.display_name).toBe('Alice')
    // former partners can no longer see each other's profile
    expect(await bob.q(`select 1 from pairplay.profiles where id = $1`, [alice.uid])).toHaveLength(0)
    // and may start fresh
    expect(await alice.rpc('create_couple', { p_name: 'New' })).toBeTruthy()
  })
})
