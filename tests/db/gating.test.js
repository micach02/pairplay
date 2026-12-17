import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client } from './harness.js'

const today = (db) => db.query(`select (now() at time zone 'utc')::date d`).then((r) => r.rows[0].d.toISOString().slice(0, 10))
const occasion = async (db, anniv, day) => {
  const r = await db.query(`select * from pairplay_private.nearest_occasion($1::date, $2::date)`, [anniv, day])
  return r.rows[0]
}

describe('shared couple space is locked until the partner accepts the invite', () => {
  let db, alice, bob, couple, invite
  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    couple = await alice.rpc('create_couple', { p_name: 'Us' })
    invite = await alice.rpc('create_invitation')
  })

  it('the pending inviter still sees their couple and invitation (so they can share the code)', async () => {
    expect(await alice.q(`select status from pairplay.couples`)).toMatchObject([{ status: 'pending' }])
    expect(await alice.q(`select code from pairplay.couple_invitations`)).toHaveLength(1)
  })

  it('RPCs for the shared space refuse a pending couple with partner_required', async () => {
    await expect(alice.rpc('send_love_note', { p_body: 'hello?' })).rejects.toThrow(/partner_required/)
    await expect(alice.rpc('submit_daily_response', { p_answer: 'hi' })).rejects.toThrow(/partner_required/)
    // the daily question itself is public, but a pending couple never sees shared answers
    expect((await alice.rpc('get_daily_state')).my_answer).toBeNull()
    expect(await alice.rpc('get_streak')).toMatchObject({ current: 0, best: 0 })   // nothing shared to count yet
    const [{ id }] = await db.query(`select id from pairplay.challenges where kind = 'anytime' limit 1`).then((r) => r.rows)
    await expect(alice.rpc('complete_challenge', { p_challenge_id: id })).rejects.toThrow(/partner_required/)
  })

  it('someone with no couple at all still gets not_in_couple', async () => {
    const lone = client(db, await createUser(db, 'Lone'))
    await expect(lone.rpc('send_love_note', { p_body: 'x' })).rejects.toThrow(/not_in_couple/)
  })

  it('direct table writes are blocked by RLS for shared-space tables', async () => {
    await expect(alice.q(`insert into pairplay.love_notes (couple_id, sender_id, body) values ($1, $2, 'sneaky')`, [couple, alice.uid])).rejects.toThrow(/row-level security|permission denied/)
    await expect(alice.q(`insert into pairplay.memory_albums (couple_id, created_by, name) values ($1, $2, 'A')`, [couple, alice.uid])).rejects.toThrow(/row-level security|permission denied/)
    await expect(alice.q(`insert into pairplay.couple_events (couple_id, title, event_date) values ($1, 'Date', current_date)`, [couple])).rejects.toThrow(/row-level security|permission denied/)
    await expect(alice.q(`insert into pairplay.memories (couple_id, uploaded_by, storage_path) values ($1, $2, $3)`, [couple, alice.uid, `${couple}/x.jpg`])).rejects.toThrow(/row-level security|permission denied/)
    await expect(alice.q(`insert into pairplay.challenges (title, description, kind, couple_id, created_by) values ('mine', '', 'anytime', $1, $2)`, [couple, alice.uid])).rejects.toThrow(/row-level security|permission denied/)
  })

  it('rows that exist can not be read through a pending couple either', async () => {
    await db.query(`insert into pairplay.love_notes (couple_id, sender_id, body) values ($1, $2, 'planted')`, [couple, alice.uid])
    await db.query(`insert into pairplay.couple_events (couple_id, title, event_date) values ($1, 'Planted', current_date)`, [couple])
    expect(await alice.q(`select 1 from pairplay.love_notes`)).toHaveLength(0)
    expect(await alice.q(`select 1 from pairplay.couple_events`)).toHaveLength(0)
    await db.query(`delete from pairplay.love_notes`)
    await db.query(`delete from pairplay.couple_events`)
  })

  it('everything unlocks as soon as the partner accepts', async () => {
    const res = await bob.rpc('accept_invitation', { p_code: invite.code })
    expect(res.ok).toBe(true)
    await alice.rpc('send_love_note', { p_body: 'finally' })
    expect(await bob.q(`select body from pairplay.love_notes`)).toMatchObject([{ body: 'finally' }])
    await alice.q(`insert into pairplay.couple_events (couple_id, title, event_date) values ($1, 'Date', current_date)`, [couple])
    expect(await bob.q(`select title from pairplay.couple_events`)).toMatchObject([{ title: 'Date' }])
    expect((await alice.rpc('get_daily_state')).question).toBeTruthy()
    await alice.rpc('get_streak')
  })

  it('leaving the couple locks it again for the person who left', async () => {
    await bob.rpc('unlink_couple')
    expect(await bob.q(`select 1 from pairplay.love_notes`)).toHaveLength(0)
    await expect(bob.rpc('send_love_note', { p_body: 'x' })).rejects.toThrow(/not_in_couple/)
  })
})

describe('nearest_occasion (monthsary / anniversary)', () => {
  let db
  beforeAll(async () => {
    db = await createDb({ seed: false })
  })

  it('is the monthsary on the same day each month, counting months', async () => {
    expect(await occasion(db, '2025-03-14', '2025-07-14')).toMatchObject({ kind: 'monthsary', n: 4, days_away: 0 })
    expect(await occasion(db, '2025-03-14', '2025-07-12')).toMatchObject({ kind: 'monthsary', n: 4, days_away: 2 })
    expect(await occasion(db, '2025-03-14', '2025-07-16')).toMatchObject({ kind: 'monthsary', n: 4, days_away: -2 })
  })

  it('every 12th month is the anniversary, counted in years', async () => {
    expect(await occasion(db, '2024-03-14', '2025-03-14')).toMatchObject({ kind: 'anniversary', n: 1, days_away: 0 })
    expect(await occasion(db, '2022-03-14', '2025-03-13')).toMatchObject({ kind: 'anniversary', n: 3, days_away: 1 })
  })

  it('clamps to the end of short months', async () => {
    const r = await occasion(db, '2025-01-31', '2025-02-27')
    expect(r.kind).toBe('monthsary')
    expect(r.occasion_date.toISOString().slice(0, 10)).toBe('2025-02-28')
    expect(r.days_away).toBe(1)
  })

  it('looks across month boundaries to the closest date', async () => {
    expect(await occasion(db, '2025-03-30', '2025-06-01')).toMatchObject({ kind: 'monthsary', n: 2 })   // Jun 30 is 29 days away, May 30 is 2 days back
    expect((await occasion(db, '2025-03-30', '2025-06-01')).days_away).toBe(-2)
  })

  it('has no occasion without an anniversary date, and first one is month 1', async () => {
    expect(await occasion(db, null, '2025-07-14')).toBeUndefined()
    expect(await occasion(db, '2025-07-10', '2025-07-12')).toMatchObject({ kind: 'monthsary', n: 1 })
  })
})

describe('monthsary and anniversary challenges', () => {
  let db, alice, bob, couple, ids
  const setAnniv = (daysAgoParts) => db.query(`update pairplay.couples set anniversary = $2::date where id = $1`, [couple, daysAgoParts])
  const pick = async (kind) => (await db.query(`select id from pairplay.challenges where kind = $1 and couple_id is null and is_active order by title limit 1`, [kind])).rows[0].id
  const shiftMonths = (d, months, days = 0) => db.query(`select (($1::date - make_interval(months => $2)) + $3 * interval '1 day')::date d`, [d, months, days]).then((r) => r.rows[0].d.toISOString().slice(0, 10))

  beforeAll(async () => {
    db = await createDb()
    alice = client(db, await createUser(db, 'Ana'))
    bob = client(db, await createUser(db, 'Bong'))
    const inv = await (async () => {
      couple = await alice.rpc('create_couple', { p_name: 'Us' })
      return alice.rpc('create_invitation')
    })()
    await bob.rpc('accept_invitation', { p_code: inv.code })
    ids = { monthsary: await pick('monthsary'), anniversary: await pick('anniversary') }
  })

  it('ships a pool of monthsary and anniversary challenges, and the migrations are idempotent', async () => {
    const count = () => db.query(`select kind, count(*)::int n from pairplay.challenges where kind in ('monthsary','anniversary') group by kind order by kind`).then((r) => r.rows)
    expect(await count()).toEqual([{ kind: 'anniversary', n: 16 }, { kind: 'monthsary', n: 24 }])      // 6 + 6 from migration 9, the rest from migration 17
    const migration = (n) => fs.readFileSync(path.resolve(import.meta.dirname, `../../supabase/migrations/${n}.sql`), 'utf8')
    // migration 9 re-installs the older challenge functions, so re-apply the ones that replaced them (11, then 17)
    for (const n of ['20240101000009_partner_gating_and_occasions', '20240101000011_longer_messages', '20240101000017_more_content_and_rotation']) await db.exec(migration(n))
    expect(await count()).toEqual([{ kind: 'anniversary', n: 16 }, { kind: 'monthsary', n: 24 }])
  })

  it('without an anniversary date there is no occasion and the special challenges are hidden', async () => {
    await db.query(`update pairplay.couples set anniversary = null where id = $1`, [couple])
    const s = await alice.rpc('get_challenges_state')
    expect(s.has_anniversary).toBe(false)
    expect(s.occasion).toBeNull()
    expect(s.challenges.some((c) => c.kind === 'monthsary' || c.kind === 'anniversary')).toBe(false)
    await expect(alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).rejects.toThrow(/not_in_season/)
  })

  it('outside the +/-3 day window the occasion is shown but locked, and completing is refused', async () => {
    const t = await today(db)
    await setAnniv(await shiftMonths(t, 5, -10))                  // monthsary is 10 days away
    const s = await alice.rpc('get_challenges_state')
    expect(s.occasion).toMatchObject({ kind: 'monthsary', active: false })
    const m = s.challenges.filter((c) => c.kind === 'monthsary')
    expect(m).toHaveLength(6)
    expect(m.every((c) => c.locked)).toBe(true)
    await expect(alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).rejects.toThrow(/not_in_season/)
  })

  it('a monthsary challenge cannot be completed in an anniversary season (kind must match)', async () => {
    const t = await today(db)
    await setAnniv(await shiftMonths(t, 12))                       // exactly 1 year today
    const s = await alice.rpc('get_challenges_state')
    expect(s.occasion).toMatchObject({ kind: 'anniversary', n: 1, active: true, days_away: 0 })
    expect(s.challenges.some((c) => c.kind === 'monthsary')).toBe(false)
    await expect(alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).rejects.toThrow(/not_in_season/)
  })

  it('within the window each partner can complete once, points count, and the partner is notified', async () => {
    const t = await today(db)
    await setAnniv(await shiftMonths(t, 4))                        // monthsary is today (or within a day if the month is shorter)
    const s0 = await alice.rpc('get_challenges_state')
    expect(s0.occasion).toMatchObject({ kind: 'monthsary', n: 4, active: true })
    ids.monthsary = s0.challenges.find((c) => c.kind === 'monthsary').id                  // one of the six on show this month
    expect(s0.challenges.find((c) => c.id === ids.monthsary)).toMatchObject({ locked: false, my_done: false })

    expect(await alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary, p_note: 'we did it' })).toMatchObject({ status: 'completed' })
    expect(await alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).toMatchObject({ status: 'already_done' })
    const s1 = await bob.rpc('get_challenges_state')
    expect(s1.challenges.find((c) => c.id === ids.monthsary)).toMatchObject({ my_done: false, partner_done: true })
    expect(await bob.q(`select 1 from pairplay.notifications where kind = 'challenge'`)).not.toHaveLength(0)
    expect(await bob.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).toMatchObject({ status: 'completed' })
    const keys = (await db.query(`select period_key from pairplay.challenge_completions where challenge_id = $1`, [ids.monthsary])).rows.map((r) => r.period_key)
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^M\d{4}-\d{2}$/)
  })

  it('a completion from an earlier month does not carry over to this monthsary', async () => {
    const t = await today(db)
    await setAnniv(await shiftMonths(t, 5))
    await db.query(`delete from pairplay.challenge_completions`)
    await db.query(`insert into pairplay.challenge_completions (challenge_id, couple_id, user_id, period_key, points)
                    values ($1, $2, $3, 'M' || to_char($4::date - interval '1 month', 'YYYY-MM'), 30)`, [ids.monthsary, couple, alice.uid, t])
    const s = await alice.rpc('get_challenges_state')
    expect(s.occasion).toMatchObject({ kind: 'monthsary', n: 5, active: true })
    expect(s.challenges.find((c) => c.id === ids.monthsary).my_done).toBe(false)
    expect(await alice.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).toMatchObject({ status: 'completed' })
  })

  it('anniversary challenges complete on the day and use a yearly period key', async () => {
    const t = await today(db)
    await setAnniv(await shiftMonths(t, 24))
    ids.anniversary = (await alice.rpc('get_challenges_state')).challenges.find((c) => c.kind === 'anniversary').id      // one of the six on show this year
    expect(await alice.rpc('complete_challenge', { p_challenge_id: ids.anniversary })).toMatchObject({ status: 'completed' })
    const [{ period_key }] = (await db.query(`select period_key from pairplay.challenge_completions where challenge_id = $1`, [ids.anniversary])).rows
    expect(period_key).toMatch(/^A\d{4}$/)
  })

  it('reminders: monthsary day gets one reminder (deduped), a far-off one gets none', async () => {
    const t = await today(db)
    await db.query(`delete from pairplay.notifications`)
    await setAnniv(await shiftMonths(t, 6, 2))                     // monthsary in about 2 days
    await alice.rpc('sync_reminders')
    await alice.rpc('sync_reminders')
    const n = await alice.q(`select title, link from pairplay.notifications where kind = 'event_reminder' and title ilike '%monthsary%'`)
    expect(n).toHaveLength(1)
    expect(n[0].title).toMatch(/6-month monthsary/)
    expect(n[0].link).toBe('/challenges')

    await db.query(`delete from pairplay.notifications`)
    await setAnniv(await shiftMonths(t, 6, 12))
    await alice.rpc('sync_reminders')
    expect(await alice.q(`select 1 from pairplay.notifications where title ilike '%monthsary%'`)).toHaveLength(0)
  })

  it('a pending (not yet accepted) couple can not complete special challenges', async () => {
    const x = client(db, await createUser(db, 'Xia'))
    await x.rpc('create_couple', { p_name: 'Solo' })
    await expect(x.rpc('complete_challenge', { p_challenge_id: ids.monthsary })).rejects.toThrow(/partner_required/)
  })
})

describe('cancelling an invitation', () => {
  let db
  beforeAll(async () => {
    db = await createDb()
  })

  it('kills the code, removes the pending space, and frees the person to create or join another', async () => {
    const ana = client(db, await createUser(db, 'Ana'))
    const bong = client(db, await createUser(db, 'Bong'))
    const cy = client(db, await createUser(db, 'Cy'))
    const couple = await ana.rpc('create_couple', { p_name: 'Us' })
    const inv = await ana.rpc('create_invitation')

    // while pending, Ana can NOT join Cy's invitation (the trap that cancel resolves)
    await cy.rpc('create_couple', { p_name: 'Cy' })
    const cyInv = await cy.rpc('create_invitation')
    expect(await ana.rpc('accept_invitation', { p_code: cyInv.code })).toMatchObject({ ok: false, error: 'already_in_couple' })

    await ana.rpc('unlink_couple', { p_erase_shared: false })               // what the "Cancel invitation" button calls
    expect(await ana.q(`select 1 from pairplay.couples`)).toHaveLength(0)    // nothing visible any more
    expect((await db.query(`select status from pairplay.couples where id = $1`, [couple])).rows[0].status).toBe('unlinked')
    expect(await bong.rpc('accept_invitation', { p_code: inv.code })).toMatchObject({ ok: false, error: 'invalid_code' })

    // free again: she can accept Cy's invitation and share the space
    expect(await ana.rpc('accept_invitation', { p_code: cyInv.code })).toMatchObject({ ok: true })
    await cy.rpc('send_love_note', { p_body: 'welcome' })
    expect(await ana.q(`select body from pairplay.love_notes`)).toMatchObject([{ body: 'welcome' }])
  })

  it('only the invitation owner can revoke the code (a stranger cannot)', async () => {
    const x = client(db, await createUser(db, 'Xan'))
    const y = client(db, await createUser(db, 'Yul'))
    const z = client(db, await createUser(db, 'Zed'))
    await x.rpc('create_couple', { p_name: 'X' })
    const inv = await x.rpc('create_invitation')
    await y.rpc('revoke_invitation')                                        // no-op for someone outside that couple
    expect(await z.rpc('accept_invitation', { p_code: inv.code })).toMatchObject({ ok: true })
  })
})

