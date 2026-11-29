// Bisaya/Pinoy pack, adults-only gate, hints, language toggle, onboarding checklist.
import { gameId } from '../../db/harness.js'

export default async function packScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const zoe = await backend.user('Lito')
  const max = await backend.user('Mina')
  await zoe.c.rpc('create_couple', { p_name: 'Lito & Mina' })
  const inv = await zoe.c.rpc('create_invitation')
  await max.c.rpc('accept_invitation', { p_code: inv.code })

  await scenario('Library: Bisaya shelf is shown, adults-only games are opt-in, and the 18+ start is consent-gated', async () => {
    const Z = await openDevice(zoe, { name: 'Lito' })
    await Z.page.goto(`${base}/games`)
    await wait(Z.page, 'Fiesta, videoke, lechon')
    const visible = await Z.page.evaluate(() => /Init: Would You Rather|Init: Truth or Dare/.test(document.body.innerText))
    if (visible) throw new Error('adults-only games visible before opting in')
    await shot(Z, '35-library-bisaya-rails')
    await Z.page.evaluate(() => document.querySelector('button[role=switch]').click()) // opt in on this device
    await wait(Z.page, 'Init: Truth or Dare')
    await shot(Z, '36-library-18plus-optin')
    await Z.page.goto(`${base}/games/init-wyr`)
    await wait(Z.page, '18+ adults only')
    await wait(Z.page, 'We are both 18+')
    const startDisabled = () => Z.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Create room|Start game/.test(b.innerText))?.disabled)
    if (!(await startDisabled())) throw new Error('start button must stay disabled until the 18+ consent box is ticked')
    await Z.page.evaluate(() => document.querySelector('input[type=checkbox]').click())
    await Z.page.waitForFunction(() => ![...document.querySelectorAll('button')].find((b) => /Create room|Start game/.test(b.innerText))?.disabled, { timeout: 8000 })
    await shot(Z, '37-game-details-18plus')
    await Z.ctx.close()
  })

  await scenario('Bisaya game: tips show under questions and can be hidden; 18+ rooms warn the person who joins', async () => {
    await backend.db.query(`update pairplay.game_questions set hint = 'Kamayan = eating with your hands.' where game_id = (select id from pairplay.games where slug = 'wyr-bisaya')`)  // make a tip deterministic
    const { code } = await zoe.c.rpc('create_room', { p_game_id: await gameId(backend.db, 'wyr-bisaya'), p_mode: 'together', p_guest_name: 'Mina', p_settings: { rounds: 3 } })
    const Z = await openDevice(zoe, { mobile: true, name: 'Lito-bisaya' })
    await Z.page.goto(`${base}/room/${code}`)
    await wait(Z.page, 'Together mode')
    await click(Z.page, 'Start game')
    for (let i = 0; i < 5; i++) {                      // the gate animates in; retry if a click lands on the exiting phase
      await click(Z.page, "I'm Lito")
      try { await wait(Z.page, 'Would you rather', 3000); break } catch { /* retry */ }
    }
    await wait(Z.page, 'Would you rather')
    await Z.page.waitForSelector('p.italic', { timeout: 8000 }) // the tip
    await shot(Z, '38-bisaya-question-with-tip')
    await Z.page.evaluate(() => localStorage.setItem('pp_hints', 'false'))
    await Z.page.reload()
    await wait(Z.page, 'Pass the phone to')          // a reload re-hides the screen (pass-the-phone gate)
    await click(Z.page, "I'm Lito")
    await wait(Z.page, 'Would you rather')
    if (await Z.page.evaluate(() => Boolean(document.querySelector('p.italic')))) throw new Error('tip still visible after turning tips off')
    await Z.ctx.close()

    const room = await zoe.c.rpc('create_room', { p_game_id: await gameId(backend.db, 'init-wyr'), p_mode: 'ldr', p_settings: { rounds: 3 } })
    const M = await openDevice(max, { mobile: true, name: 'Mina-18' })
    await M.page.goto(`${base}/room/${room.code}`)
    await wait(M.page, 'Adults-only game (18+)')
    await shot(M, '39-18plus-waiting-room')
    await M.ctx.close()
  })

  await scenario('The onboarding checklist guides a new user and can be dismissed', async () => {
    const nova = await backend.user('Nova')
    const N = await openDevice(nova, { name: 'Nova' })
    await N.page.goto(`${base}/dashboard`)
    await wait(N.page, 'Getting started')
    await wait(N.page, 'Create your couple space')
    await shot(N, '40-dashboard-new-user')
    await N.page.evaluate(() => document.querySelector('button[aria-label="Hide getting started"]').click())
    await N.page.reload()
    await wait(N.page, 'Play together')
    if (await N.page.evaluate(() => /Getting started/.test(document.body.innerText))) throw new Error('checklist came back after being dismissed')
    await N.ctx.close()
  })

  await scenario('Dashboard "Quick game" never starts an adults-only game', async () => {
    const since = (await backend.db.query('select now() as t')).rows[0].t          // only count rooms created by THIS scenario
    const Z = await openDevice(zoe, { name: 'Lito-quick' })
    for (let i = 0; i < 4; i++) {
      await Z.page.goto(`${base}/dashboard`)
      await wait(Z.page, 'Quick game')
      await click(Z.page, 'Quick game')
      await Z.page.waitForFunction(() => location.pathname.includes('/room/'), { timeout: 15000 })
    }
    const adult = await backend.db.query(`select count(*)::int n from pairplay.game_rooms r join pairplay.games g on g.id = r.game_id
      where r.host_id = $1 and 'naughty' = any(g.tags) and r.created_at > $2`, [zoe.id, since])
    const made = await backend.db.query('select count(*)::int n from pairplay.game_rooms where host_id = $1 and created_at > $2', [zoe.id, since])
    if (made.rows[0].n < 4) throw new Error('expected the 4 quick games to have created rooms')
    if (adult.rows[0].n !== 0) throw new Error('quick game picked an adults-only game')
    await Z.ctx.close()
  })

  await scenario('Intimacy games: hidden until opt-in, explicit consent wording, locked start, and a warning in the room', async () => {
    const Z = await openDevice(zoe, { name: 'Lito-intimacy' })
    await Z.page.goto(`${base}/games`)
    await wait(Z.page, 'Fiesta, videoke, lechon')
    if (await Z.page.evaluate(() => /Desire Menu|After Dark/.test(document.body.innerText))) throw new Error('intimacy games visible before opting in')
    await Z.page.evaluate(() => document.querySelector('button[role=switch]').click())
    await wait(Z.page, 'Desire Menu')
    await wait(Z.page, 'After Dark')
    await shot(Z, '56-library-intimacy')

    await Z.page.goto(`${base}/games/intimacy-desire-menu`)
    await wait(Z.page, '18+ explicit')
    await wait(Z.page, 'talks openly about sex and desire')
    await wait(Z.page, 'We are both adults (18+)')
    const startDisabled = () => Z.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Create room|Start game/.test(b.innerText))?.disabled)
    if (!(await startDisabled())) throw new Error('start must stay disabled until the explicit-content consent box is ticked')
    await Z.page.evaluate(() => document.querySelector('input[type=checkbox]').click())
    await Z.page.waitForFunction(() => ![...document.querySelectorAll('button')].find((b) => /Create room|Start game/.test(b.innerText))?.disabled, { timeout: 8000 })
    await shot(Z, '57-intimacy-details')

    // the room itself warns again, and the desire menu offers three answers
    const { code } = await zoe.c.rpc('create_room', { p_game_id: await gameId(backend.db, 'intimacy-desire-menu'), p_mode: 'together', p_guest_name: 'Mina', p_settings: { rounds: 3 } })
    await Z.page.goto(`${base}/room/${code}`)
    await wait(Z.page, 'talks openly about sex and desire')
    await wait(Z.page, 'skip anything or stop')
    await shot(Z, '58-intimacy-room-warning')
    await Z.ctx.close()
  })

  await scenario('Intimacy games never show up as a "Quick game" or featured pick', async () => {
    const featured = await backend.db.query(`select count(*)::int n from pairplay.games where 'explicit' = any(tags) and is_featured`)
    if (featured.rows[0].n !== 0) throw new Error('an explicit game is featured')
    await backend.db.query(`update pairplay.game_rooms set status = 'abandoned' where game_id in (select id from pairplay.games where 'explicit' = any(tags))`)   // the room from the previous scenario would legitimately list under Active sessions
    const Z = await openDevice(zoe, { name: 'Lito-quick' })
    await Z.page.goto(`${base}/dashboard`)
    await wait(Z.page, 'Quick game')
    if (await Z.page.evaluate(() => /Desire Menu|After Dark|Tonight's Mood|Know My Desires/.test(document.body.innerText))) throw new Error('intimacy game surfaced on the dashboard')
    await Z.ctx.close()
  })
}
