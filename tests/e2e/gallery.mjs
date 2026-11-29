// Visual gallery: seeds a realistic couple and screenshots every main page at desktop + phone sizes.
//   node tests/e2e/gallery.mjs [outSubfolder] [--skip-build]
// Not part of the pass/fail suite. It is for looking at the UI (e.g. before/after a redesign).
import fs from 'node:fs'
import path from 'node:path'
import { createKit, OUT, PORT } from './kit.mjs'

const sub = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'gallery'
const dir = path.join(OUT, sub)
fs.mkdirSync(dir, { recursive: true })

const kit = await createKit({ skipBuild: process.argv.includes('--skip-build') })
const { backend, openDevice } = kit
const base = `http://127.0.0.1:${PORT}`

try {
  const ana = await backend.user('Ana')
  const ben = await backend.user('Ben')
  await ana.c.rpc('create_couple', { p_name: 'Ana & Ben' })
  const inv = await ana.c.rpc('create_invitation')
  await ben.c.rpc('accept_invitation', { p_code: inv.code })
  const db = backend.db
  const cid = (await db.query(`select couple_id from pairplay.couple_members where user_id = $1`, [ana.id])).rows[0].couple_id

  // anniversary 4 months ago today -> a monthsary is happening now (occasion challenges open)
  await db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date where id = $1`, [cid])
  await db.query(`update pairplay.profiles set bio = 'Coffee, long walks and bad puns.' where id = $1`, [ana.id])

  // daily question: both answered (revealed)
  await ana.c.rpc('submit_daily_response', { p_answer: 'Cooking pancakes together on a lazy Sunday morning.' })
  await ben.c.rpc('submit_daily_response', { p_answer: 'Watching the sunset at the pier with you, no phones.' })

  // love notes
  const notes = [
    [ana, 'Good morning, you. I hope today is kind to you 💜'],
    [ben, 'Thinking about our trip to Bohol. Can we go back soon?'],
    [ana, 'I saved you the last slice of cake. You are welcome.'],
    [ben, 'Proud of you for finishing that big project!'],
    [ana, 'Miss you already. See you tonight?'],
  ]
  for (const [u, body] of notes) await u.c.rpc('send_love_note', { p_body: body })
  await db.query(`update pairplay.love_notes set is_favorite = true, reactions = jsonb_build_object($1::text, '❤️') where body like 'Proud of you%'`, [ana.id])

  // challenges
  const ch = (await db.query(`select id from pairplay.challenges where kind in ('daily','weekly','anytime') and couple_id is null and is_active order by title limit 3`)).rows
  for (const c of ch) await ana.c.rpc('complete_challenge', { p_challenge_id: c.id, p_note: 'Done together, it was fun!' })
  await ben.c.rpc('complete_challenge', { p_challenge_id: ch[0].id })

  // calendar events
  await db.query(`insert into pairplay.couple_events (couple_id, created_by, title, kind, event_date, repeats_yearly, reminder_days_before)
    values ($1, $2, 'Ben''s birthday', 'birthday', (current_date + 9)::date - interval '27 years', true, 3),
           ($1, $2, 'Weekend in Siargao', 'special', (current_date + 20)::date, false, 7),
           ($1, $2, 'Dinner at Mama''s', 'custom', (current_date + 2)::date, false, 1)`, [cid, ana.id])

  // favorites + a game history
  const games = (await db.query(`select id from pairplay.games where slug in ('would-you-rather','couple-trivia','wyr-bisaya')`)).rows
  for (const g of games) await db.query(`insert into pairplay.user_favorites (user_id, game_id) values ($1, $2) on conflict do nothing`, [ana.id, g.id])
  const gid = (await db.query(`select id from pairplay.games where slug = 'would-you-rather'`)).rows[0].id
  const room = await ana.c.rpc('create_room', { p_game_id: gid, p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
  await ben.c.rpc('join_room', { p_code: room.code })
  await ben.c.rpc('set_ready', { p_room_id: room.room_id, p_ready: true })
  await ana.c.rpc('start_game', { p_room_id: room.room_id })
  for (let i = 0; i < 3; i++) {
    const s = await ana.c.rpc('get_room_state', { p_room_id: room.room_id })
    const r = s.rounds.find((x) => x.round_no === s.room.current_round)
    const pa = s.players.find((p) => p.controller_id === ana.id)
    const pb = s.players.find((p) => p.controller_id === ben.id)
    await ana.c.rpc('submit_answer', { p_round_id: r.id, p_player_id: pa.id, p_option_id: r.question.options[0].id })
    await ben.c.rpc('submit_answer', { p_round_id: r.id, p_player_id: pb.id, p_option_id: r.question.options[i === 1 ? 1 : 0].id })
    if (i < 2) await ana.c.rpc('advance_round', { p_room_id: room.room_id, p_from_round_no: i + 1 }).catch((e) => console.log('advance', e.message))
  }
  // an open room too, for "Active sessions"
  await ana.c.rpc('create_room', { p_game_id: (await db.query(`select id from pairplay.games where slug = 'truth-or-dare'`)).rows[0].id, p_mode: 'together', p_guest_name: 'Ben', p_settings: { rounds: 5 } })

  // notifications for Ana
  await db.query(`select pairplay_private.notify($1, 'love_note', 'New love note from Ben 💌', null, '/notes')`, [ana.id])
  await db.query(`select pairplay_private.notify($1, 'challenge', 'Ben completed a challenge ✨', 'Cook your first shared meal', '/challenges')`, [ana.id])
  await db.query(`select pairplay_private.notify($1, 'event_reminder', 'Your 4-month monthsary 💞 is today!', 'Special monthsary challenges are waiting for you two.', '/challenges')`, [ana.id])
  await db.query(`select pairplay_private.notify($1, 'game_invite', 'Ben invited you to play Would You Rather?', null, '/games')`, [ana.id])

  const pages = [
    ['dashboard', '/dashboard', 'Featured games'], ['daily', '/daily', 'One question a day'], ['notes', '/notes', 'Love notes'],
    ['challenges', '/challenges', 'Couple challenges'], ['calendar', '/calendar', 'Our calendar'], ['favorites', '/favorites', 'Favorites'],
    ['notifications', '/notifications', 'Notifications'], ['couple', '/pair', 'Couple details'], ['profile', '/profile', 'Your profile'],
    ['settings', '/settings', 'Delete my account'], ['games', '/games', 'All games'], ['game-details', '/games/would-you-rather', 'How to play'],
  ]
  for (const mobile of [false, true]) {
    const D = await openDevice(ana, { mobile, name: mobile ? 'Ana-m' : 'Ana' })
    for (const [name, route, text] of pages) {
      await D.page.goto(base + route)
      try {
        await D.page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout: 15000 }, text)
      } catch { console.log('  (did not see', JSON.stringify(text), 'on', route, ')') }
      await new Promise((r) => setTimeout(r, 1100))
      await D.page.screenshot({ path: path.join(dir, `${name}-${mobile ? 'm' : 'd'}.png`), fullPage: true })
      if (mobile) {
        const over = await D.page.evaluate(() => {
          const w = 390                                                              // the emulated phone width (innerWidth grows with overflowing content)
          if (document.documentElement.scrollWidth <= w + 1) return null
          const bad = []
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect()
            if (r.width && r.right > w + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.no-scrollbar, [class*="overflow-x"]')) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 4).join('.')} right=${Math.round(r.right)}`)
          }
          return { scrollWidth: document.documentElement.scrollWidth, w, bad: bad.slice(0, 6) }
        })
        if (over) console.log('  OVERFLOW on', route, JSON.stringify(over))
      }
    }
    // the finished room's results page
    await D.page.goto(`${base}/room/${room.code}`)
    await new Promise((r) => setTimeout(r, 2500))
    await D.page.screenshot({ path: path.join(dir, `results-${mobile ? 'm' : 'd'}.png`), fullPage: true })
    await D.ctx.close()
  }
  console.log('Screenshots in', dir)
} catch (e) {
  console.error('gallery failed:', e)
  process.exitCode = 1
} finally {
  await kit.finish().catch(() => {})
}
