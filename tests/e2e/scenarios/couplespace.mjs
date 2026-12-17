// The couple space page: banner, numbers, shared bucket list, journey, date ideas, edit dialog, invite panel.
// Two real browsers per scenario, real UI, real SQL.

export default async function coupleSpaceScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const db = backend.db
  const ona = await backend.user('Ona')
  const paz = await backend.user('Paz')
  await ona.c.rpc('create_couple', { p_name: 'Ona & Paz' })
  const inv = await ona.c.rpc('create_invitation')
  await paz.c.rpc('accept_invitation', { p_code: inv.code })
  const cid = (await db.query(`select couple_id from pairplay.couple_members where user_id = $1`, [ona.id])).rows[0].couple_id
  // the page counts from the visitor's local date; the database's current_date is UTC, a different day for part of the night
  const now = new Date()
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  await db.query(`update pairplay.couples set anniversary = ($2::date - interval '14 months 3 days')::date where id = $1`, [cid, localToday])
  const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > 391)
  const bucketText = (page) => page.$eval('[aria-label="Our bucket list"]', (el) => el.innerText)
  const waitIn = async (page, sel, text, timeout = 15000) => {
    try {
      await page.waitForFunction((s, t) => document.querySelector(s)?.innerText.includes(t), { timeout }, sel, text)
    } catch {
      const seen = await page.evaluate((s) => (document.querySelector(s)?.innerText || '(missing)').replace(/\s+/g, ' ').slice(0, 300), sel)
      throw new Error(`waiting for "${text}" in ${sel}, but it shows: ${seen}`)
    }
  }
  const settle = () => new Promise((r) => setTimeout(r, 500))              // a dialog's autofocus runs ~30 ms after it opens

  await scenario('Couple space: banner, numbers, journey and shortcuts for a couple together 14 months', async () => {
    const O = await openDevice(ona, { name: 'Ona-space' })
    await O.page.goto(`${base}/pair`)
    await wait(O.page, 'Ona & Paz')
    await wait(O.page, '1 year, 2 months, 3 days')                                    // the breakdown in the banner
    await wait(O.page, 'Together in numbers')
    await wait(O.page, 'days together')
    await wait(O.page, 'to your 2-year anniversary')
    await wait(O.page, 'Our journey')
    await wait(O.page, '1-year anniversary')                                          // reached
    await wait(O.page, 'reached')
    await wait(O.page, 'Date idea of the day')
    await wait(O.page, 'Members')
    await wait(O.page, 'Couple details')
    const links = await O.page.$$eval('nav[aria-label="Shared space shortcuts"] a', (as) => as.map((a) => a.getAttribute('href')))
    if (links.length !== 6) throw new Error('expected 6 shortcuts, got ' + links.join(','))
    await shot(O, '90-couple-space')
    await O.ctx.close()
  })

  await scenario('Edit our space: motto and cover change for both partners', async () => {
    const O = await openDevice(ona, { name: 'Ona-edit' })
    await O.page.goto(`${base}/pair`)
    await wait(O.page, 'Ona & Paz')
    await click(O.page, 'Edit our space')
    await wait(O.page, 'Either of you can change these')
    await settle()
    await O.page.type('input[placeholder="Two hearts, one playground"]', 'Forever and a day')
    await O.page.click('button[aria-label="Ocean"]')
    await shot(O, '91-couple-edit-dialog')
    await click(O.page, 'Save changes')
    await wait(O.page, 'Saved. Your partner sees it too.')
    await wait(O.page, 'Forever and a day')                                           // in the banner
    await O.ctx.close()

    const P = await openDevice(paz, { name: 'Paz-edit' })
    await P.page.goto(`${base}/pair`)
    await wait(P.page, 'Forever and a day')
    const cover = await P.page.$eval('section[aria-label="Your couple space"]', (el) => el.style.backgroundImage)
    if (!cover.includes('#0EA5E9') && !cover.toLowerCase().includes('rgb(14, 165, 233)')) throw new Error('partner does not see the ocean cover: ' + cover)
    await P.ctx.close()

    // the edit link used by "Set our anniversary" opens the dialog directly
    const O2 = await openDevice(ona, { name: 'Ona-edit2' })
    await O2.page.goto(`${base}/pair#edit`)
    await wait(O2.page, 'Either of you can change these')
    await O2.ctx.close()
  })

  await scenario('Bucket list: add, tick off, see each other\'s changes, duplicates refused, remove', async () => {
    const O = await openDevice(ona, { name: 'Ona-bucket' })
    const P = await openDevice(paz, { mobile: true, name: 'Paz-bucket' })
    await O.page.goto(`${base}/pair`)
    await wait(O.page, 'Our bucket list')
    await wait(O.page, 'Nothing here yet')                                            // empty state with starters

    await O.page.click('input[aria-label="New bucket list item"]')
    await O.page.keyboard.type('Sunset at the seawall', { delay: 10 })
    await O.page.keyboard.press('Enter')
    await waitIn(O.page, '[aria-label="Our bucket list"]', 'Sunset at the seawall')
    await waitIn(O.page, '[aria-label="Our bucket list"]', 'Added by you')
    if ((await O.page.$eval('input[aria-label="New bucket list item"]', (e) => e.value)) !== '') throw new Error('the input was not cleared')

    // a duplicate is refused with a friendly message
    await O.page.keyboard.type('sunset at the SEAWALL')
    await O.page.keyboard.press('Enter')
    await wait(O.page, 'already on your list')
    await O.page.$eval('input[aria-label="New bucket list item"]', (e) => { e.focus() })
    await O.page.keyboard.down('Control'); await O.page.keyboard.press('KeyA'); await O.page.keyboard.up('Control'); await O.page.keyboard.press('Backspace')

    // starter chips are gone, a second item arrives from a date idea
    await click(O.page, 'Add to our bucket list')
    await O.page.waitForFunction(() => document.body.innerText.includes('On our list'), { timeout: 8000 })
    await waitIn(O.page, '[aria-label="Our bucket list"]', '0 of 2 done')

    // Paz (a phone) sees both, with who added them
    await P.page.goto(`${base}/pair`)
    await wait(P.page, 'Our bucket list')
    await waitIn(P.page, '[aria-label="Our bucket list"]', 'Sunset at the seawall')
    await waitIn(P.page, '[aria-label="Our bucket list"]', 'Added by Ona')
    // ...and ticks one off
    await P.page.click('button[role="checkbox"][aria-label$="Sunset at the seawall"]')
    await wait(P.page, 'Ticked off!')
    await waitIn(P.page, '[aria-label="Our bucket list"]', '1 of 2 done')
    await waitIn(P.page, '[aria-label="Our bucket list"]', 'Done by you')
    if (await sideways(P.page)) throw new Error('the couple space scrolls sideways on a phone')
    await shot(P, '92-couple-bucket-mobile')

    // Ona reloads and sees who did it
    await O.page.reload()
    await wait(O.page, 'Our bucket list')
    await waitIn(O.page, '[aria-label="Our bucket list"]', 'Done by Paz')
    await waitIn(O.page, '[aria-label="Our bucket list"]', 'DONE TOGETHER (1)')

    // untick and remove (with a confirm)
    await O.page.click('button[role="checkbox"][aria-label$="Sunset at the seawall"]')
    await waitIn(O.page, '[aria-label="Our bucket list"]', '0 of 2 done')
    await O.page.click('button[aria-label="Remove Sunset at the seawall"]')
    await wait(O.page, 'Remove this from the list?')
    await click(O.page, 'Remove', { exact: true })
    await O.page.waitForFunction(() => !document.querySelector('[aria-label="Our bucket list"]').innerText.includes('Sunset at the seawall'), { timeout: 8000 })
    const rows = (await db.query(`select title from pairplay.bucket_items where couple_id = $1`, [cid])).rows
    if (rows.length !== 1) throw new Error('expected one item left in the database, got ' + rows.length)

    await O.ctx.close()
    await P.ctx.close()
  })

  await scenario('Date idea: shuffles, filters, and is the same for both partners', async () => {
    const O = await openDevice(ona, { name: 'Ona-idea' })
    const P = await openDevice(paz, { name: 'Paz-idea' })
    const title = (d) => d.page.$eval('[aria-label="Date idea"] h2', (e) => e.innerText)
    await O.page.goto(`${base}/pair`)
    await P.page.goto(`${base}/pair`)
    await wait(O.page, 'Date idea of the day')
    await wait(P.page, 'Date idea of the day')
    const first = await title(O)
    if (first !== (await title(P))) throw new Error('the two partners see different ideas of the day')
    await click(O.page, 'Another idea')
    await wait(O.page, 'Date idea')
    if ((await title(O)) === first) throw new Error('Another idea did not change the idea')
    await O.page.waitForFunction(() => !document.body.innerText.includes('Date idea of the day'), { timeout: 3000 })    // no longer "of the day"
    await O.page.click('[aria-label="Idea type"] button:nth-child(1)')                                                   // keep it deterministic: pick the Long distance filter
    await O.page.evaluate(() => [...document.querySelectorAll('[aria-label="Idea type"] button')].find((b) => /long distance/i.test(b.innerText)).click())
    await O.page.waitForFunction(() => document.querySelector('[aria-label="Date idea"]').innerText.includes('Long distance'), { timeout: 3000 })
    await O.ctx.close()
    await P.ctx.close()
  })

  await scenario('Pending invitation: steps, share links and things to do while waiting', async () => {
    const quin = await backend.user('Quin')
    await quin.c.rpc('create_couple', { p_name: 'Quin & Someone' })
    await quin.c.rpc('create_invitation')
    const Q = await openDevice(quin, { name: 'Quin-pending' })
    await Q.page.goto(`${base}/pair`)
    await wait(Q.page, 'Invite your partner')
    await wait(Q.page, 'Invitation sent')
    await wait(Q.page, 'While you wait')
    const links = await Q.page.$$eval('[aria-label="Send the invitation with"] a', (as) => as.map((a) => a.getAttribute('href')))
    if (links.length !== 5) throw new Error('expected 5 share links, got ' + links.length)
    if (!links[0].startsWith('https://wa.me/?text=') || !decodeURIComponent(links[0]).includes('/join/')) throw new Error('WhatsApp link is wrong: ' + links[0])
    if (!links.some((l) => l.startsWith('sms:')) || !links.some((l) => l.startsWith('mailto:'))) throw new Error('missing sms / email links')
    await shot(Q, '93-invite-panel')
    await Q.ctx.close()

    const M = await openDevice(quin, { mobile: true, name: 'Quin-mobile' })
    await M.page.goto(`${base}/pair`)
    await wait(M.page, 'Invite your partner')
    if (await sideways(M.page)) throw new Error('the invite panel scrolls sideways on a phone')
    await shot(M, '94-invite-panel-mobile')
    await M.ctx.close()
  })

  await scenario('Not connected: explains how it works and offers to create or join', async () => {
    const rae = await backend.user('Rae')
    const R = await openDevice(rae, { mobile: true, name: 'Rae' })
    await R.page.goto(`${base}/pair`)
    await wait(R.page, 'Create a private space')
    await wait(R.page, 'Send the invitation')
    await wait(R.page, 'Play, write and remember')
    await wait(R.page, 'Create your couple space')
    await wait(R.page, 'Got an invitation?')
    if (await sideways(R.page)) throw new Error('scrolls sideways on a phone')
    await shot(R, '95-pair-not-connected-mobile')
    await R.ctx.close()
  })
}
