// App-wide scenarios: every page renders, pairing through the real UI, library, daily
// question sync, notes, challenges, admin gating. Real UI + real SQL (RLS applies).

export default async function appScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const zoe = await backend.user('Zoe')
  const max = await backend.user('Max')
  await zoe.c.rpc('create_couple', { p_name: 'Zoe & Max' })
  const inv = await zoe.c.rpc('create_invitation')
  await max.c.rpc('accept_invitation', { p_code: inv.code })
  await zoe.c.q(`update pairplay.couples set anniversary = (current_date - 95) where id = pairplay.current_couple_id()`).catch(() => {})
  await backend.db.query(`update pairplay.couples set anniversary = (current_date - 95)`)

  const notBroken = async (page, route) => {
    const broken = await page.evaluate(() => /Oops, something broke/i.test(document.body.innerText))
    if (broken) throw new Error(`${route} crashed (error boundary)`)
  }

  // ---------------------------------------------------------------- smoke: every page
  await scenario('Every page renders without crashing (connected couple)', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    const routes = [
      ['/dashboard', 'Featured games'], ['/games', 'All games'], ['/games/would-you-rather', 'How to play'], ['/games/love-language-quiz', 'self-reflection'],
      ['/games/couple-challenges', 'Open challenges'], ['/pair', 'Couple details'], ['/daily', 'One question a day'], ['/challenges', 'Couple challenges'], ['/notes', 'Love notes'],
      ['/memories', 'Our memories'], ['/calendar', 'Our calendar'], ['/favorites', 'Favorites'], ['/notifications', 'Notifications'], ['/profile', 'Your profile'],
      ['/settings', 'Delete my account'], ['/', 'one playground'], ['/about', 'About PairPlay'], ['/how-it-works', 'How PairPlay works'], ['/privacy', 'Privacy Policy'],
      ['/terms', 'Terms'], ['/this-page-does-not-exist', "couldn't find that page"], ['/admin', "couldn't find that page"],
    ]
    for (const [route, text] of routes) {
      await Z.page.goto(base + route)
      await wait(Z.page, text)
      await notBroken(Z.page, route)
    }
    if (Z.errors.length) throw new Error('uncaught page errors: ' + Z.errors.map((e) => e.message).join('; '))
    await Z.page.goto(`${base}/dashboard`)
    await wait(Z.page, 'Featured games')
    await shot(Z, '20-dashboard-desktop')
    await Z.ctx.close()
  })

  await scenario('Dashboard & games library on a phone', async () => {
    const Z = await openDevice(zoe, { mobile: true, name: 'Zoe-mobile' })
    await Z.page.goto(`${base}/dashboard`)
    await wait(Z.page, 'Featured games')
    // no horizontal scrolling at 390px wide
    const overflow = await Z.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    if (overflow) throw new Error('dashboard scrolls horizontally on mobile')
    await shot(Z, '21-dashboard-mobile')
    await Z.page.goto(`${base}/games`)
    await wait(Z.page, 'All games')
    const overflow2 = await Z.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    if (overflow2) throw new Error('games library scrolls horizontally on mobile')
    await shot(Z, '22-games-mobile')
    await Z.ctx.close()
  })

  // ---------------------------------------------------------------- client-side navigation (regression: React 19 effect-cleanup crash)
  await scenario('Client-side navigation: clicking through every page and into a game never crashes', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe-nav' })
    await Z.page.goto(`${base}/dashboard`)
    await wait(Z.page, 'Featured games')
    const hops = [['/games', 'All games'], ['/daily', 'One question a day'], ['/challenges', 'Couple challenges'], ['/notes', 'Love notes'], ['/memories', 'Our memories'],
      ['/calendar', 'Our calendar'], ['/favorites', 'Favorites'], ['/notifications', 'Notifications'], ['/settings', 'Delete my account'], ['/dashboard', 'Featured games']]
    for (const [href, text] of hops) {
      await Z.page.evaluate((h) => document.querySelector(`aside a[href="${h}"], header a[href="${h}"]`)?.click(), href)
      await wait(Z.page, text)
      await notBroken(Z.page, href)
    }
    // Tabs on the challenges page, then leave it (Tabs uses ref callbacks)
    await Z.page.evaluate(() => document.querySelector('aside a[href="/challenges"]').click())
    await wait(Z.page, 'Couple challenges')
    await click(Z.page, 'History')
    await click(Z.page, 'All')
    await Z.page.evaluate(() => document.querySelector('aside a[href="/games"]').click())
    await wait(Z.page, 'All games')
    // Games -> a game -> a room, all client-side
    await Z.page.evaluate(() => document.querySelector('a[href="/games/this-or-that"]').click())
    await wait(Z.page, 'How to play')
    await click(Z.page, 'Together')
    await click(Z.page, 'Start game')
    await wait(Z.page, 'Together mode')
    await notBroken(Z.page, 'room via client navigation')
    if (Z.errors.length) throw new Error('uncaught page errors: ' + Z.errors.map((e) => e.message).join('; '))
    await Z.ctx.close()
  })

  // ---------------------------------------------------------------- library
  await scenario('Games library: search, filters, favorites and categories work', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    await Z.page.goto(`${base}/games?sort=title`)
    await wait(Z.page, '17 games')                                          // 21 games minus the 4 adults-only ones (hidden by default)
    const total = await Z.page.$$eval('article', (a) => a.length)
    await Z.page.goto(`${base}/games`)
    await wait(Z.page, 'All games')
    await Z.page.type('input[type=search]', 'couple trivia')
    await wait(Z.page, '1 game')
    await Z.page.goto(`${base}/games?filter=romantic`)
    await wait(Z.page, ' games')
    const n = await Z.page.$$eval('article', (a) => a.length)
    if (!(n > 0 && n < total)) throw new Error(`romantic filter should narrow ${total} games, got ${n}`)
    await Z.page.goto(`${base}/games?filter=bisaya`)
    await wait(Z.page, 'Bisaya Edition')
    await wait(Z.page, 'Visayas Trivia')
    await Z.page.goto(`${base}/games?filter=favorites`)
    await wait(Z.page, 'No favorites yet')
    await Z.page.goto(`${base}/games?category=deep-conversations`)
    await wait(Z.page, 'Deep Talk')
    await shot(Z, '23-games-desktop')
    await Z.ctx.close()
  })

  // ---------------------------------------------------------------- pairing UI
  await scenario('Pairing: create couple, share code, partner confirms, both see connected; bad codes rejected', async () => {
    const cara = await backend.user('Cara')
    const dan = await backend.user('Dan')
    const C = await openDevice(cara, { name: 'Cara' })
    const D = await openDevice(dan, { mobile: true, name: 'Dan' })
    await C.page.goto(`${base}/pair`)
    await wait(C.page, 'Create your couple space')
    await C.page.type('input[placeholder^="e.g."]', 'Cara & Dan')
    await shot(C, '24-pair-not-connected')
    await click(C.page, 'Create & get invitation')
    await wait(C.page, 'Invite your partner')
    const code = (await C.page.evaluate(() => document.body.innerText)).match(/\/join\/([A-Z2-9]{8})/)?.[1]
    if (!code) throw new Error('invitation link not shown')
    await shot(C, '25-pair-invite')

    await D.page.goto(`${base}/join/${code}`)
    await wait(D.page, 'Cara invited you')
    await shot(D, '26-join-confirm-mobile')
    await click(D.page, 'Confirm')
    await wait(D.page, 'Featured games')                                      // landed on the dashboard
    await wait(D.page, 'Partner')                                             // status chip shows the pairing
    await wait(C.page, 'Couple details', 20000)                               // inviter's page flipped to connected on its own
    await shot(C, '27-pair-connected')

    // The code is now used and a stranger gets a clear error
    const eve = await backend.user('Eve')
    const E = await openDevice(eve, { name: 'Eve' })
    await E.page.goto(`${base}/join/${code}`)
    await wait(E.page, "can't be used")
    await E.page.goto(`${base}/join/ZZZZZZZZ`)
    await wait(E.page, "can't be used")
    await C.ctx.close(); await D.ctx.close(); await E.ctx.close()
  })

  // ---------------------------------------------------------------- start a game from the UI
  await scenario('Starting a Together game from the game page (no partner account)', async () => {
    const eve = await backend.user('Evie')
    const E = await openDevice(eve, { mobile: true, name: 'Evie' })
    await E.page.goto(`${base}/games/would-you-rather`)
    await wait(E.page, 'Set up your game')
    await wait(E.page, 'Connect with your partner to unlock')               // LDR is gated without a couple
    await shot(E, '28-game-details-mobile')
    await click(E.page, 'Start game')
    await wait(E.page, 'Together mode')
    await click(E.page, 'Start game')
    await wait(E.page, 'Pass the phone to')
    await E.ctx.close()
  })

  await scenario('Starting a long-distance room from the game page invites the partner', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    const M = await openDevice(max, { mobile: true, name: 'Max' })
    await Z.page.goto(`${base}/games/this-or-that`)
    await wait(Z.page, 'Create room & invite')
    await shot(Z, '29-game-details-desktop')
    await click(Z.page, 'Create room & invite')
    await wait(Z.page, 'Waiting room')
    const code = (await Z.page.evaluate(() => document.body.innerText)).match(/\/room\/([A-Z2-9]{6})/)?.[1]
    if (!code) throw new Error('room link not shown')
    // Max got a notification with a link to the room
    const notes = await max.c.q(`select title, link from pairplay.notifications where kind = 'game_invite' order by created_at desc limit 1`)
    if (!notes[0] || notes[0].link !== `/room/${code}`) throw new Error('partner was not notified about the room')
    await M.page.goto(`${base}/notifications`)
    await wait(M.page, 'wants to play')
    await Z.ctx.close(); await M.ctx.close()
  })

  // ---------------------------------------------------------------- daily question
  await scenario('Daily question: answers stay hidden until both answered, then reveal for both', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    const M = await openDevice(max, { mobile: true, name: 'Max' })
    await Z.page.goto(`${base}/daily`)
    await wait(Z.page, 'One question a day')
    await Z.page.type('textarea', 'Zoe says: sunsets by the sea')
    await click(Z.page, 'Submit my answer')
    await wait(Z.page, 'Waiting for Max')
    await M.page.goto(`${base}/daily`)
    await wait(M.page, 'One question a day')
    const hidden = await M.page.evaluate(() => document.body.innerText.includes('sunsets by the sea'))
    if (hidden) throw new Error("partner's answer visible before answering")
    await M.page.type('textarea', 'Max says: pancakes on Sunday')
    await click(M.page, 'Submit my answer')
    await wait(M.page, 'Zoe says: sunsets by the sea', 15000)               // revealed on Max's side
    await shot(M, '30-daily-revealed-mobile')
    await Z.page.reload()
    await wait(Z.page, 'Max says: pancakes on Sunday')                      // and on Zoe's
    await Z.ctx.close(); await M.ctx.close()
  })

  // ---------------------------------------------------------------- notes & challenges
  await scenario('Love notes: send, partner sees it', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    const M = await openDevice(max, { mobile: true, name: 'Max' })
    await Z.page.goto(`${base}/notes`)
    await wait(Z.page, 'No notes yet')
    await Z.page.type('textarea', 'You make my day better 💜')
    await Z.page.keyboard.press('Enter')
    await wait(Z.page, 'You make my day better')
    await M.page.goto(`${base}/notes`)
    await wait(M.page, 'You make my day better')
    await shot(M, '31-notes-mobile')
    await Z.page.reload()
    await wait(Z.page, 'Seen')                                              // read receipt reached the sender
    await Z.ctx.close(); await M.ctx.close()
  })

  await scenario('Challenges: complete today\'s challenge and see it in history', async () => {
    const Z = await openDevice(zoe, { name: 'Zoe' })
    await Z.page.goto(`${base}/challenges`)
    await wait(Z.page, "Today's daily")
    await click(Z.page, 'Mark complete')
    await wait(Z.page, 'Mark as complete')
    await click(Z.page, 'Complete ✨')
    await wait(Z.page, 'Completed ✓')
    await shot(Z, '32-challenges')
    await Z.ctx.close()
  })

  // ---------------------------------------------------------------- admin gating
  await scenario('Admin area: regular users get a 404, admins see the panel', async () => {
    const root = await backend.user('Root')
    await backend.db.query(`update pairplay.profiles set role = 'admin' where id = $1`, [root.id])
    const R = await openDevice(root, { name: 'Root' })
    await R.page.goto(`${base}/admin`)
    await wait(R.page, 'Most played games')
    await wait(R.page, 'Connected couples')
    await shot(R, '33-admin')
    await R.page.goto(`${base}/admin/questions`)
    await wait(R.page, 'New question')
    await R.page.goto(`${base}/admin/games`)
    await wait(R.page, 'Categories')
    await R.ctx.close()
  })

  await scenario('Signed-out visitors are sent to log in and returned afterwards', async () => {
    const V = await openDevice(null, { name: 'Visitor' })
    await V.page.goto(`${base}/games`)
    await wait(V.page, 'Welcome back')
    if (!V.page.url().includes('/login?next=%2Fgames')) throw new Error('missing next param: ' + V.page.url())
    await shot(V, '34-login')
    await V.page.goto(`${base}/register`)
    await wait(V.page, 'Create your account')
    await V.ctx.close()
  })
}
