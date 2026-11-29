// The page revamp: Home, Daily, Notes, Challenges, Calendar, Favorites, Notifications, Couple, Profile, Settings.
// Real UI + real SQL. Also a guard that no main page scrolls sideways on a phone.

export default async function redesignScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const lia = await backend.user('Lia')
  const kit = await backend.user('Kit')
  await lia.c.rpc('create_couple', { p_name: 'Lia & Kit' })
  const inv = await lia.c.rpc('create_invitation')
  await kit.c.rpc('accept_invitation', { p_code: inv.code })
  const db = backend.db
  const cid = (await db.query(`select couple_id from pairplay.couple_members where user_id = $1`, [lia.id])).rows[0].couple_id
  // together exactly 4 months: the 4-month monthsary is today
  await db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date where id = $1`, [cid])
  await db.query(`insert into pairplay.couple_events (couple_id, created_by, title, kind, event_date, repeats_yearly, reminder_days_before) values ($1, $2, 'Date night', 'special', current_date, false, 1)`, [cid, lia.id])
  for (const [kind, title] of [['love_note', 'New love note from Kit'], ['challenge', 'Kit completed a challenge'], ['game_invite', 'Kit invited you to play']]) {
    await db.query(`select pairplay_private.notify($1, $2, $3, null, '/notes')`, [lia.id, kind, title])
  }
  const text = (page) => page.evaluate(() => document.body.innerText)
  const sideways = (page, w = 390) => page.evaluate((width) => document.documentElement.scrollWidth > width + 1, w)

  await scenario('Home announces a monthsary that is happening today and links to the special challenges', async () => {
    const L = await openDevice(lia, { name: 'Lia-home' })
    await L.page.goto(`${base}/dashboard`)
    await wait(L.page, 'Happy 4-month monthsary')
    await wait(L.page, 'days together')                                               // hero chip
    await shot(L, '73-home-occasion')
    await click(L.page, 'Open special challenges')
    await wait(L.page, 'Couple challenges')
    await wait(L.page, 'Level 1')                                                      // challenges hero shows the level
    await wait(L.page, 'Sparks')
    await wait(L.page, 'points to Flame')
    await L.ctx.close()
  })

  await scenario('Daily question: progress steps, quick starters and the week strip', async () => {
    const L = await openDevice(lia, { name: 'Lia-daily' })
    await L.page.goto(`${base}/daily`)
    await wait(L.page, 'One question a day')
    await wait(L.page, 'You answer')
    await wait(L.page, 'Reveal together')
    await wait(L.page, 'New question in')
    await L.page.waitForSelector('[aria-label="Your last seven days"]')
    // a starter fills the empty box; it never overwrites what you already typed
    await L.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('I felt most loved when')).click())
    const typed = await L.page.$eval('textarea', (el) => el.value)
    if (!typed.startsWith('I felt most loved when')) throw new Error('starter did not fill the answer box: ' + typed)
    await shot(L, '74-daily-starter')
    await L.ctx.close()
  })

  await scenario('Calendar: an event shows as a chip in its day (desktop) and the page fits a phone', async () => {
    const L = await openDevice(lia, { name: 'Lia-cal' })
    await L.page.goto(`${base}/calendar`)
    await wait(L.page, 'Our calendar')
    await L.page.waitForFunction(() => [...document.querySelectorAll('[role=gridcell]')].some((c) => /Date night/.test(c.innerText)), { timeout: 15000 })
    await wait(L.page, 'Next:')                                                        // hero chip with the next date
    await wait(L.page, 'saved event')
    await L.ctx.close()
    const M = await openDevice(lia, { mobile: true, name: 'Lia-cal-m' })
    await M.page.goto(`${base}/calendar`)
    await wait(M.page, 'Coming up')
    if (await sideways(M.page)) throw new Error('calendar scrolls sideways on a phone')
    await M.ctx.close()
  })

  await scenario('Notifications: grouped by day, filter to unread, mark all read', async () => {
    const L = await openDevice(lia, { name: 'Lia-notifs' })
    await L.page.goto(`${base}/notifications`)
    await wait(L.page, 'Kit completed a challenge')
    await wait(L.page, 'Today')                                                        // day group heading
    const unreadCount = await L.page.evaluate(() => document.querySelectorAll('[aria-label="Unread"]').length)
    if (unreadCount < 3) throw new Error('expected at least 3 unread notifications, saw ' + unreadCount)
    await L.page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((t) => /unread/i.test(t.innerText)).click())
    await wait(L.page, 'Kit invited you to play')
    await shot(L, '75-notifications')
    await click(L.page, 'Mark all read')
    await wait(L.page, "You're all caught up")
    await wait(L.page, 'No unread notifications')                                      // the Unread tab is now empty
    await L.page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((t) => /^all/i.test(t.innerText.trim())).click())
    await wait(L.page, 'Kit completed a challenge')                                    // still listed under All
    await L.ctx.close()
  })

  await scenario('Settings: the side navigation jumps to a section and highlights it', async () => {
    const L = await openDevice(lia, { name: 'Lia-settings' })
    await L.page.goto(`${base}/settings`)
    await wait(L.page, 'Delete my account')
    await L.page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Settings sections"] button')].find((b) => b.offsetParent && /Display & content/.test(b.innerText)).click())
    await L.page.waitForFunction(() => document.getElementById('display').getBoundingClientRect().top < 300, { timeout: 8000 })
    await L.page.waitForFunction(() => [...document.querySelectorAll('nav[aria-label="Settings sections"] button')].some((b) => b.offsetParent && b.getAttribute('aria-current') === 'true' && /Display/.test(b.innerText)), { timeout: 8000 })
    await shot(L, '76-settings-nav')
    await L.ctx.close()
  })

  await scenario('Profile: the preview of how your partner sees you updates as you type', async () => {
    const L = await openDevice(lia, { name: 'Lia-profile' })
    await L.page.goto(`${base}/profile`)
    await wait(L.page, 'How your partner sees you')
    await L.page.$eval('input[name="preferred_name"]', (el) => { el.focus(); el.select() })
    await L.page.keyboard.type('Lia-bear')
    await L.page.waitForFunction(() => [...document.querySelectorAll('p')].some((p) => p.innerText.trim() === 'Lia-bear'), { timeout: 5000 })
    await wait(L.page, 'You have unsaved changes')
    await shot(L, '77-profile')
    await L.ctx.close()
  })

  await scenario('Couple space: days together, countdowns and shortcuts', async () => {
    const L = await openDevice(lia, { name: 'Lia-couple' })
    await L.page.goto(`${base}/pair`)
    await wait(L.page, 'Couple details')
    await wait(L.page, 'days together')
    await wait(L.page, 'to your 1-year anniversary')
    await wait(L.page, '4-month monthsary')
    const links = await L.page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Shared space shortcuts"] a')].map((a) => a.getAttribute('href')))
    if (links.length !== 6) throw new Error('expected 6 shortcuts, got ' + links.join(','))
    await L.ctx.close()
  })

  await scenario('Favorites: tabs filter the sections', async () => {
    const L = await openDevice(lia, { name: 'Lia-fav' })
    await L.page.goto(`${base}/favorites`)
    await wait(L.page, 'Favorites')
    await L.page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((t) => /^notes/i.test(t.innerText.trim())).click())
    await wait(L.page, 'Love notes')
    if ((await text(L.page)).includes('Browse games')) throw new Error('Games section should be hidden on the Notes tab')
    await L.ctx.close()
  })

  await scenario('No main page scrolls sideways on a phone', async () => {
    const M = await openDevice(lia, { mobile: true, name: 'Lia-m' })
    const routes = ['/dashboard', '/daily', '/notes', '/challenges', '/calendar', '/favorites', '/notifications', '/pair', '/profile', '/settings', '/games', '/games/would-you-rather', '/memories']
    const bad = []
    for (const r of routes) {
      await M.page.goto(base + r)
      await new Promise((res) => setTimeout(res, 1500))
      if (await sideways(M.page)) bad.push(r)
    }
    if (bad.length) throw new Error('horizontal scrolling on a phone: ' + bad.join(', '))
    await M.ctx.close()
  })
}
