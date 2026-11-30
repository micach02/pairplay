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

  await scenario('Edit profile: the preview of how your partner sees you updates as you type', async () => {
    const L = await openDevice(lia, { name: 'Lia-profile' })
    await L.page.goto(`${base}/profile/edit`)
    await wait(L.page, 'How your partner sees you')
    await L.page.$eval('input[name="preferred_name"]', (el) => { el.focus(); el.select() })
    await L.page.keyboard.type('Lia-bear')
    await L.page.waitForFunction(() => [...document.querySelectorAll('p')].some((p) => p.innerText.trim() === 'Lia-bear'), { timeout: 5000 })
    await wait(L.page, 'Unsaved changes')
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
    const routes = ['/dashboard', '/daily', '/notes', '/challenges', '/calendar', '/favorites', '/notifications', '/pair', '/profile', '/profile/partner', '/profile/edit', '/settings', '/games', '/games/would-you-rather', '/memories']
    const bad = []
    for (const r of routes) {
      await M.page.goto(base + r)
      await new Promise((res) => setTimeout(res, 1500))
      if (await sideways(M.page)) bad.push(r)
    }
    if (bad.length) throw new Error('horizontal scrolling on a phone: ' + bad.join(', '))
    await M.ctx.close()
  })

  // ------------------------------------------------------------------------------------------------ partner profile
  await scenario('Partner profile: switcher, their bio and details, entry points, and nothing private', async () => {
    await db.query(`update pairplay.profiles set bio = 'Sunsets, pancakes and terrible puns', preferred_name = 'Kitty' where id = $1`, [kit.id])
    const L = await openDevice(lia, { name: 'Lia-partner' })
    await L.page.goto(`${base}/profile`)
    await wait(L.page, 'My profile')
    await wait(L.page, "Kitty's profile")                                              // the "You | partner" switcher
    await click(L.page, "Kitty's profile")
    await wait(L.page, 'Your partner')
    await wait(L.page, 'Sunsets, pancakes and terrible puns')
    await wait(L.page, 'also Kit')                                                     // display name next to the nickname
    await wait(L.page, 'On PairPlay since')
    await wait(L.page, 'days with you')
    await wait(L.page, 'You & Kitty')
    await wait(L.page, 'Send a love note')
    if (!L.page.url().endsWith('/profile/partner')) throw new Error('unexpected url ' + L.page.url())
    const body = await text(L.page)
    if (/kit@example\.com/i.test(body)) throw new Error("the partner's email is shown on their profile page")
    await shot(L, '78-partner-profile')

    // other ways in: the top-bar partner chip, the notes header avatar, the couple page
    await L.page.goto(`${base}/dashboard`)
    await wait(L.page, 'Featured games')
    await L.page.waitForFunction(() => document.querySelector('a[aria-label^="Pairing status"]')?.getAttribute('href') === '/profile/partner', { timeout: 10000 }).catch(() => {})   // the couple loads a moment after the page
    const chip = await L.page.$eval('a[aria-label^="Pairing status"]', (a) => a.getAttribute('href'))
    if (chip !== '/profile/partner') throw new Error('top-bar chip goes to ' + chip)
    await L.page.goto(`${base}/notes`)
    await L.page.waitForSelector('a[href="/profile/partner"][aria-label^="View"]', { timeout: 15000 })
    await L.page.goto(`${base}/pair`)
    await wait(L.page, 'Couple details')
    const hrefs = await L.page.$$eval('a', (as) => as.filter((a) => /View profile/.test(a.innerText)).map((a) => a.getAttribute('href')))
    if (JSON.stringify(hrefs.sort()) !== JSON.stringify(['/profile', '/profile/partner'])) throw new Error('members links: ' + hrefs.join(','))
    await L.ctx.close()

    // and from Kit's side, Lia is the partner
    await db.query(`update pairplay.profiles set bio = 'Tea, tabletop games and long walks' where id = $1`, [lia.id])
    const K = await openDevice(kit, { mobile: true, name: 'Kit-partner' })
    await K.page.goto(`${base}/profile/partner`)
    await wait(K.page, 'Tea, tabletop games and long walks')
    await wait(K.page, 'Lia')
    if (await sideways(K.page)) throw new Error('partner profile scrolls sideways on a phone')
    await shot(K, '79-partner-profile-mobile')
    await K.ctx.close()
  })

  await scenario('Partner profile is locked while the invitation is pending, and the switcher stays hidden', async () => {
    const pearl = await backend.user('Pearl')
    await pearl.c.rpc('create_couple', { p_name: 'Just me for now' })
    await pearl.c.rpc('create_invitation')
    const P = await openDevice(pearl, { name: 'Pearl' })
    await P.page.goto(`${base}/profile/partner`)
    await wait(P.page, 'unlocks when your partner joins')
    await P.page.goto(`${base}/profile`)
    await wait(P.page, 'Your profile')
    if (await P.page.$('nav[aria-label="Profiles"]')) throw new Error('the profile switcher should be hidden without a connected partner')
    await P.ctx.close()
  })

  await scenario('My profile is a page to look at, not a form; editing is a separate page with a save bar you can discard', async () => {
    const quinn = await backend.user('Quinn')
    const Q = await openDevice(quinn, { name: 'Quinn' })
    await Q.page.goto(`${base}/profile`)
    await wait(Q.page, 'Make it yours')
    await wait(Q.page, '0%')
    await wait(Q.page, 'Add a photo')
    await wait(Q.page, 'How are you feeling?')
    await wait(Q.page, 'Edit profile')
    if (await Q.page.$('form') || await Q.page.$('textarea') || await Q.page.$('input[type="text"]')) throw new Error('the profile page should not be a form')
    await shot(Q, '80-profile-showcase')

    // a nudge jumps straight to its field on the edit page
    await click(Q.page, 'Write a short bio')
    await wait(Q.page, 'Edit profile')
    await Q.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'bio', { timeout: 5000 })
    await Q.page.type('textarea', 'Hello there')
    await wait(Q.page, 'Unsaved changes')
    await wait(Q.page, '11/280')                                                       // bio counter
    await shot(Q, '81-profile-unsaved')
    await click(Q.page, 'Discard')
    await wait(Q.page, 'No changes yet')
    if ((await Q.page.$eval('textarea', (el) => el.value)) !== '') throw new Error('Discard did not clear the edit')
    // save for real: you land back on your profile with the bio shown and the nudge ticked
    await Q.page.type('textarea', 'Now with a bio')
    await click(Q.page, 'Save changes')
    await wait(Q.page, 'Profile saved')
    await wait(Q.page, 'About me')
    await wait(Q.page, 'Now with a bio')
    if (!Q.page.url().endsWith('/profile')) throw new Error('should return to /profile, got ' + Q.page.url())
    await Q.page.waitForFunction(() => document.body.innerText.includes('17%'), { timeout: 8000 })   // 1 of 6 steps
    await Q.ctx.close()
  })

  await scenario('Profile extras: birthday, love language, favorites, cover and mood reach the partner, the calendar and the dashboard', async () => {
    const d = new Date(Date.now() + 5 * 864e5)
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const L = await openDevice(lia, { name: 'Lia-extras' })
    await L.page.goto(`${base}/profile/edit`)
    await wait(L.page, 'Birthday & love language')
    await L.page.waitForSelector('#birthday')
    await L.page.evaluate((v) => {                                                    // a date input: set it the way React expects
      const el = document.getElementById('birthday')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, `1996-${mm}-${dd}`)
    await L.page.select('#love_language', 'touch')
    await L.page.type('#fav_food', 'Sinigang')
    await L.page.type('#fav_song', 'Kay Tagal Kitang Hinintay')
    await click(L.page, 'Hungry')                                                     // quick mood chip fills emoji + text
    await L.page.click('button[aria-label="Ocean"]')
    await L.page.waitForFunction(() => document.querySelector('button[aria-label="Ocean"]').getAttribute('aria-checked') === 'true')
    await shot(L, '82-profile-edit-extras')
    await click(L.page, 'Save changes')
    await wait(L.page, 'Profile saved')
    await wait(L.page, 'Get to know me')
    await wait(L.page, 'Physical touch')
    await wait(L.page, 'Sinigang')
    await wait(L.page, 'Hungry')                                                      // the mood bubble on the banner
    await wait(L.page, 'Your birthday is in 5 days')
    const desktopLink = await L.page.$('aside a[href="/profile"]')
    if (!desktopLink) throw new Error('Profile is missing from the sidebar')
    await shot(L, '83-profile-extras')
    await L.ctx.close()

    // the partner sees them, including how to love Lia and the birthday countdown
    const K = await openDevice(kit, { name: 'Kit-extras' })
    await K.page.goto(`${base}/profile/partner`)
    await wait(K.page, 'Get to know Lia')
    await wait(K.page, 'Physical touch')
    await wait(K.page, 'Kay Tagal Kitang Hinintay')
    await wait(K.page, 'Hungry')
    await wait(K.page, 'How Lia feels loved')
    await wait(K.page, "Lia's birthday is in 5 days")
    await shot(K, '84-partner-profile-extras')

    // ...and the birthday lands on the shared calendar and in the "coming up" list
    await K.page.goto(`${base}/calendar`)
    await wait(K.page, "Lia's birthday")
    await K.page.goto(`${base}/dashboard`)
    await wait(K.page, "Lia's birthday")
    await K.ctx.close()
  })

  await scenario('One tap sets your mood and your partner sees it; it can be cleared', async () => {
    const K = await openDevice(kit, { name: 'Kit-mood' })
    await K.page.goto(`${base}/profile`)
    await wait(K.page, 'How are you feeling?')
    await click(K.page, 'Sleepy')
    await wait(K.page, 'Mood set: Sleepy')
    const L = await openDevice(lia, { name: 'Lia-mood' })
    await L.page.goto(`${base}/profile/partner`)
    await wait(L.page, 'Sleepy')
    await L.ctx.close()
    await click(K.page, 'Clear')
    await wait(K.page, 'Mood cleared')
    const left = await db.query(`select status_emoji, status_text, status_updated_at from pairplay.profiles where id = $1`, [kit.id])
    if (left.rows[0].status_text !== null || left.rows[0].status_updated_at !== null) throw new Error('mood not cleared in the database')
    await K.ctx.close()
  })

  await scenario('Profile pages fit a phone once they are full of details', async () => {
    const M = await openDevice(lia, { mobile: true, name: 'Lia-profile-m' })
    for (const r of ['/profile', '/profile/edit', '/profile/partner']) {
      await M.page.goto(base + r)
      await new Promise((res) => setTimeout(res, 1500))
      if (await sideways(M.page)) throw new Error(r + ' scrolls sideways on a phone')
    }
    await M.page.goto(`${base}/profile`)
    await wait(M.page, 'Get to know me')
    await shot(M, '85-profile-mobile')
    await M.ctx.close()
  })
}
