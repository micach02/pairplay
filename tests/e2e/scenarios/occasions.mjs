// Shared space locked until the partner accepts + monthsary / anniversary in the calendar and challenges.
// Real UI + real SQL (RLS applies), so the lock is the server's, not just hidden buttons.

export default async function occasionScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const gone = async (page, text, ms = 1500) => {
    await new Promise((r) => setTimeout(r, ms))
    if (await page.evaluate((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), text)) throw new Error(`"${text}" should not be on the page`)
  }

  const pia = await backend.user('Pia')
  const rio = await backend.user('Rio')

  await scenario('Pending invitation: the whole shared space stays locked until the partner accepts', async () => {
    await pia.c.rpc('create_couple', { p_name: 'Pia & Rio' })
    const inv = await pia.c.rpc('create_invitation')
    const P = await openDevice(pia, { name: 'Pia' })

    await P.page.goto(`${base}/dashboard`)
    await wait(P.page, 'Waiting for your partner')
    await gone(P.page, 'Featured games', 0).catch(() => {})                         // games are still shown; only the shared cards are locked
    await shot(P, '50-dashboard-pending')

    for (const [route, feature] of [['/notes', 'Love notes'], ['/daily', 'The daily question'], ['/challenges', 'Couple challenges'], ['/memories', 'Memories'], ['/calendar', 'The calendar']]) {
      await P.page.goto(base + route)
      await wait(P.page, `${feature} unlocks when your partner joins`)
      await wait(P.page, 'Share my invitation')
    }
    await shot(P, '51-notes-locked')

    // the server refuses too, even if someone bypasses the UI
    let refused = false
    try { await pia.c.rpc('send_love_note', { p_body: 'sneaking in' }) } catch (e) { refused = /partner_required/.test(e.message) }
    if (!refused) throw new Error('send_love_note was not refused for a pending couple')

    // the partner accepts: everything opens without re-creating anything
    await rio.c.rpc('accept_invitation', { p_code: inv.code })
    await P.page.goto(`${base}/notes`)
    await wait(P.page, 'Love notes')
    await gone(P.page, 'unlocks when your partner joins', 800)
    await P.page.goto(`${base}/dashboard`)
    await wait(P.page, 'Featured games')
    await gone(P.page, 'Waiting for your partner', 500)
    await P.ctx.close()
  })

  await scenario('Calendar shows monthsaries (and the anniversary) from the anniversary date', async () => {
    // got together exactly 4 months ago -> the 4-month monthsary is today, so it is on this month's grid
    await backend.db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date where id = (select couple_id from pairplay.couple_members where user_id = $1 and left_at is null)`, [pia.id])
    const P = await openDevice(pia, { name: 'Pia' })
    await P.page.goto(`${base}/calendar`)
    await wait(P.page, 'Our calendar')
    await wait(P.page, 'Coming up')
    await wait(P.page, '-month monthsary')                                           // in "Coming up"
    await shot(P, '52-calendar-monthsary')
    // the day cell for a monthsary carries an event dot and is listed when selected
    const found = await P.page.evaluate(() => [...document.querySelectorAll('[role=gridcell]')].some((c) => /1 event/.test(c.getAttribute('aria-label') || '')))
    if (!found) throw new Error('no calendar day is marked with the monthsary')
    await P.ctx.close()
  })

  await scenario('Monthsary challenges unlock around the date, are completed once each, and lock again later', async () => {
    const P = await openDevice(pia, { name: 'Pia' })

    // occasion is today
    await backend.db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date where id = (select couple_id from pairplay.couple_members where user_id = $1 and left_at is null)`, [pia.id])
    await P.page.goto(`${base}/challenges`)
    await wait(P.page, 'month monthsary')
    await wait(P.page, 'Open now')
    await shot(P, '53-challenges-monthsary')
    await click(P.page, 'Mark complete')                                              // the first card on the page is a special challenge
    await wait(P.page, 'Mark as complete')
    await click(P.page, 'Complete ✨')
    await wait(P.page, 'Completed ✓')

    // occasion far away: shown but locked
    await backend.db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months' + interval '12 days')::date where id = (select couple_id from pairplay.couple_members where user_id = $1 and left_at is null)`, [pia.id])
    await P.page.goto(`${base}/challenges`)
    await wait(P.page, 'Special challenges unlock 3 days before')
    await gone(P.page, 'Open now', 300)

    // no anniversary: invitation to set one
    await backend.db.query(`update pairplay.couples set anniversary = null where id = (select couple_id from pairplay.couple_members where user_id = $1 and left_at is null)`, [pia.id])
    await P.page.goto(`${base}/challenges`)
    await wait(P.page, 'Set our anniversary')
    await shot(P, '54-challenges-no-anniversary')
    await P.ctx.close()
  })

  await scenario('Anniversary challenges: the year count and the special set are shown on the day', async () => {
    await backend.db.query(`update pairplay.couples set anniversary = (current_date - interval '2 years')::date where id = (select couple_id from pairplay.couple_members where user_id = $1 and left_at is null)`, [pia.id])
    const P = await openDevice(pia, { name: 'Pia' })
    await P.page.goto(`${base}/challenges`)
    await wait(P.page, 'Happy 2-year anniversary')
    await wait(P.page, 'Open now')
    // six of the pool are on show each year (they rotate), so check against the ones the server picked
    const picked = (await pia.c.rpc('get_challenges_state')).challenges.filter((c) => c.kind === 'anniversary').map((c) => c.title)
    if (picked.length !== 6) throw new Error(`expected 6 anniversary challenges on show, got ${picked.length}`)
    const text = await P.page.evaluate(() => document.body.innerText)
    const missing = picked.filter((t) => !text.includes(t))
    if (missing.length) throw new Error('anniversary challenges are not listed: ' + missing.join(', '))
    await shot(P, '55-challenges-anniversary')
    await P.ctx.close()
  })

  await scenario('Cancel invitation: confirm dialog, the code dies, and the person can join someone else instead', async () => {
    const kai = await backend.user('Kai')
    const lea = await backend.user('Lea')
    const mo = await backend.user('Mo')
    await kai.c.rpc('create_couple', { p_name: 'Kai & Lea' })
    const kaiInv = await kai.c.rpc('create_invitation')
    await mo.c.rpc('create_couple', { p_name: 'Mo & Lea' })
    const moInv = await mo.c.rpc('create_invitation')

    const K = await openDevice(kai, { name: 'Kai' })
    await K.page.goto(`${base}/pair`)
    await wait(K.page, 'Invite your partner')
    await click(K.page, 'Cancel invitation')
    await wait(K.page, 'Cancel this invitation?')
    await click(K.page, 'Keep it')                                                   // backing out changes nothing
    await gone(K.page, 'Cancel this invitation?', 800)
    await wait(K.page, 'Invite your partner')
    await click(K.page, 'Cancel invitation')
    await wait(K.page, 'Cancel this invitation?')
    await shot(K, '59-cancel-invitation-dialog')
    await click(K.page, 'Yes, cancel it')
    await wait(K.page, 'Create your couple space')                                   // back to create / join
    await wait(K.page, 'Got an invitation?')                                         // the join-with-code panel is available again
    await shot(K, '60-after-cancel')

    // the cancelled code no longer works for Lea
    const res = await lea.c.rpc('accept_invitation', { p_code: kaiInv.code })
    if (res.ok || res.error !== 'invalid_code') throw new Error('cancelled code still accepted: ' + JSON.stringify(res))

    // Kai is free to accept Mo's invitation now
    const joined = await kai.c.rpc('accept_invitation', { p_code: moInv.code })
    if (!joined.ok) throw new Error('Kai could not join another invitation after cancelling: ' + JSON.stringify(joined))
    await K.ctx.close()
  })

  await scenario('Long messages: a 3,000-character love note and a long challenge message arrive in full', async () => {
    const letter = ('I love you more every day. ').repeat(110).slice(0, 2960) + ' END-OF-LETTER'
    const setValue = (page, selector, value) => page.evaluate((sel, v) => {
      const el = document.querySelector(sel)
      if (!el) throw new Error('no element for ' + sel)
      if (el.tagName !== 'TEXTAREA') throw new Error(sel + ' is a ' + el.tagName)
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v)        // React-friendly set
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, selector, value)

    const P = await openDevice(pia, { name: 'Pia' })
    await P.page.goto(`${base}/notes`)
    await wait(P.page, 'Love notes')
    await P.page.waitForSelector('#note-text', { timeout: 15000 })
    await setValue(P.page, '#note-text', letter)
    await wait(P.page, '/5,000')                                                         // the counter appears for long messages
    const grew = await P.page.evaluate(() => document.querySelector('#note-text').getBoundingClientRect().height)
    if (grew < 100) throw new Error('the message box did not grow for a long letter (height ' + grew + ')')
    await shot(P, '61-long-note-composer')
    await P.page.evaluate(() => document.querySelector('button[aria-label="Send note"]').click())
    await wait(P.page, 'END-OF-LETTER')

    const R = await openDevice(rio, { name: 'Rio' })
    await R.page.goto(`${base}/notes`)
    await wait(R.page, 'END-OF-LETTER')                                                   // the partner sees the whole thing
    await shot(R, '62-long-note-received')

    // a long message when completing a challenge
    await P.page.goto(`${base}/challenges`)
    await wait(P.page, 'Couple challenges')
    await click(P.page, 'Mark complete')
    await wait(P.page, 'Mark as complete')
    await P.page.waitForSelector('[role=dialog] textarea', { timeout: 15000 })
    await setValue(P.page, '[role=dialog] textarea', letter.slice(0, 1800) + ' CHALLENGE-LETTER-END')
    await click(P.page, 'Complete ✨')
    await wait(P.page, 'Completed ✓')
    await new Promise((r) => setTimeout(r, 2500))                                          // let the confetti finish
    await P.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'History').click())
    await shot(P, '63-challenge-long-note')
    await wait(P.page, 'CHALLENGE-LETTER-END')                                            // the full message shows in history
    await shot(P, '63-challenge-long-note')
    await P.ctx.close(); await R.ctx.close()
  })
}
