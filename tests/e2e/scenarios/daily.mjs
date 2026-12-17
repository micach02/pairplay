// The daily question page: drafts, edit, nudge, reactions, follow-ups, history, and (the regression) polling that
// never flashes the page or drops what you are typing. Two real browsers per scenario, real UI, real SQL.

export default async function dailyScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const db = backend.db
  const pair = async (a, b, name) => {
    await a.c.rpc('create_couple', { p_name: name })
    const inv = await a.c.rpc('create_invitation')
    await b.c.rpc('accept_invitation', { p_code: inv.code })
    return (await db.query(`select couple_id from pairplay.couple_members where user_id = $1`, [a.id])).rows[0].couple_id
  }
  const polls = (name) => backend.log.rpc.filter((r) => r.uid === name && r.fn === 'get_daily_state').length
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  await scenario('Daily: a draft survives a reload, the first answerer is announced, reveal, reactions and "talk about it"', async () => {
    const dee = await backend.user('Dee')
    const eli = await backend.user('Eli')
    await pair(dee, eli, 'Dee & Eli')
    const D = await openDevice(dee, { name: 'Dee-daily' })
    await D.page.goto(`${base}/daily`)
    await wait(D.page, 'One question a day')
    await D.page.type('textarea', 'My half-written answer about')
    await wait(D.page, 'Draft saved on this device')
    await D.page.reload()
    await wait(D.page, 'One question a day')
    await D.page.waitForSelector('textarea')
    if ((await D.page.$eval('textarea', (e) => e.value)) !== 'My half-written answer about') throw new Error('the draft was lost on reload')
    const caret = await D.page.evaluate(() => ({ focused: document.activeElement === document.querySelector('textarea'), at: document.querySelector('textarea').selectionStart, len: document.querySelector('textarea').value.length }))
    if (!caret.focused || caret.at !== caret.len) throw new Error(`the box should be focused with the cursor at the end of the draft (focused ${caret.focused}, caret ${caret.at}/${caret.len})`)

    // Eli answers first: Dee is told, and her draft is still there
    await eli.c.rpc('submit_daily_response', { p_answer: 'Eli says: rainy mornings' })
    await D.page.reload()
    await wait(D.page, 'Eli already answered')
    if ((await D.page.$eval('textarea', (e) => e.value)) !== 'My half-written answer about') throw new Error('the draft was lost')
    const hidden = await D.page.evaluate(() => document.body.innerText.includes('rainy mornings'))
    if (hidden) throw new Error("the partner's answer is visible before answering")
    await D.page.type('textarea', ' hot chocolate')
    if ((await D.page.$eval('textarea', (e) => e.value)) !== 'My half-written answer about hot chocolate') throw new Error('typing after a restored draft landed in the wrong place')
    await click(D.page, 'Submit my answer')
    await wait(D.page, 'Eli says: rainy mornings', 15000)                              // revealed straight away
    await wait(D.page, 'Talk about it')
    await shot(D, '102-daily-revealed')

    // reactions: yours reach Eli, his reach you
    await D.page.click('[aria-label="React to their answer"] button[aria-label="Send 😍"]')
    await D.page.waitForFunction(() => document.querySelector('button[aria-label="Remove 😍"]')?.getAttribute('aria-pressed') === 'true', { timeout: 8000 })
    const stored = (await db.query(`select reaction from pairplay.daily_responses where user_id = $1 and question_date = (now() at time zone 'utc')::date`, [eli.id])).rows[0]?.reaction
    if (stored !== '😍') throw new Error('the reaction was not stored: ' + stored)
    await eli.c.rpc('react_daily_answer', { p_emoji: '❤️' })
    await D.page.reload()
    await wait(D.page, 'Eli says: rainy mornings')
    await D.page.waitForFunction(() => [...document.querySelectorAll('[title="Eli reacted"]')].some((e) => e.innerText.includes('❤️')), { timeout: 10000 })

    // "talk about it" opens a love note that already quotes the question
    await click(D.page, 'Start a love note about it')
    await D.page.waitForSelector('#note-text', { timeout: 10000 })
    const v = await D.page.$eval('#note-text', (e) => e.value)
    if (!v.startsWith("About today's question (")) throw new Error('the note was not prefilled: ' + v)
    await D.ctx.close()
  })

  await scenario('Daily: waiting state lets you edit and nudge once, and polling never flashes the page or steals focus', async () => {
    const fay = await backend.user('Fay')
    const gus = await backend.user('Gus')
    await pair(fay, gus, 'Fay & Gus')
    const F = await openDevice(fay, { name: 'Fay-daily' })
    await F.page.goto(`${base}/daily`)
    await wait(F.page, 'One question a day')
    await F.page.type('textarea', 'Fay first answer')
    await click(F.page, 'Submit my answer')
    await wait(F.page, 'Waiting for Gus')

    // mark the question heading: if a poll swapped the card for a skeleton, this exact node would be gone
    await F.page.evaluate(() => document.querySelector('main h2').setAttribute('data-keep', '1'))
    await click(F.page, 'Edit my answer')
    await F.page.waitForSelector('textarea')
    if ((await F.page.$eval('textarea', (e) => e.value)) !== 'Fay first answer') throw new Error('editing did not start from the saved answer')
    await F.page.click('textarea')
    await F.page.keyboard.press('End')
    await F.page.keyboard.type(' (edited)')
    const before = polls('Fay')
    await sleep(11500)                                                                  // one full polling interval (10 s)
    if (polls('Fay') <= before) throw new Error('the page did not poll while waiting for the partner')
    const kept = await F.page.evaluate(() => ({
      node: Boolean(document.querySelector('main h2[data-keep]')),
      value: document.querySelector('textarea')?.value,
      focused: document.activeElement === document.querySelector('textarea'),
    }))
    if (!kept.node) throw new Error('a background refresh replaced the page content with a loading skeleton')
    if (kept.value !== 'Fay first answer (edited)') throw new Error('the text being edited changed: ' + kept.value)
    if (!kept.focused) throw new Error('a background refresh took focus away from the answer box')
    await click(F.page, 'Save my answer')
    await wait(F.page, 'Answer updated')
    await wait(F.page, 'Fay first answer (edited)')

    // one nudge a day
    await click(F.page, 'Remind Gus')
    await wait(F.page, 'Reminder sent')
    const note = (await db.query(`select title from pairplay.notifications where user_id = $1 and title like '%waiting for your answer%'`, [gus.id])).rows
    if (note.length !== 1) throw new Error('expected one nudge notification, got ' + note.length)
    let again = ''
    try { await fay.c.rpc('nudge_daily_answer') } catch (e) { again = e.message }
    if (!/already_nudged/.test(again)) throw new Error('a second nudge was not refused: ' + again)
    await F.page.reload()
    await wait(F.page, 'Waiting for Gus')
    await F.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /reminder sent/i.test(b.innerText) && b.disabled), { timeout: 8000 })   // remembered after a reload

    // Gus answers on his own device: Fay's page reveals by itself, with no reload
    await gus.c.rpc('submit_daily_response', { p_answer: 'Gus says: mangoes' })
    await wait(F.page, 'Gus says: mangoes', 25000)
    if (await F.page.evaluate(() => [...document.querySelectorAll('button')].some((b) => /edit my answer/i.test(b.innerText)))) throw new Error('an answer can still be edited after the reveal')
    await F.ctx.close()
  })

  await scenario('Daily: past days can be searched, filtered and reacted to; the page fits a phone', async () => {
    const hal = await backend.user('Hal')
    const ivy = await backend.user('Ivy')
    const cid = await pair(hal, ivy, 'Hal & Ivy')
    const qs = (await db.query(`select id from pairplay.daily_questions order by id limit 6`)).rows
    for (let i = 1; i <= 6; i++) {
      await db.query(`insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer) values ($1, $2, $3, current_date - $4::int, $5)`, [qs[i - 1].id, cid, hal.id, i, `Hal answer ${i}`])
      if (i !== 5) await db.query(`insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer) values ($1, $2, $3, current_date - $4::int, $5)`, [qs[i - 1].id, cid, ivy.id, i, `Ivy answer ${i}`])
    }
    const H = await openDevice(hal, { name: 'Hal-daily' })
    await H.page.goto(`${base}/daily`)
    await wait(H.page, 'Previous days')
    await wait(H.page, '6 answered')
    await H.page.waitForSelector('input[aria-label="Search previous questions"]')
    await wait(H.page, 'Your streak')

    await H.page.type('input[aria-label="Search previous questions"]', 'Ivy answer 2')
    await H.page.waitForFunction(() => document.querySelectorAll('section[aria-label="Previous questions"] details').length === 1, { timeout: 5000 })
    await H.page.click('button[aria-label="Clear search"]')
    await click(H.page, 'Only you')
    await H.page.waitForFunction(() => document.querySelectorAll('section[aria-label="Previous questions"] details').length === 1, { timeout: 5000 })
    await click(H.page, 'Both answered')
    await H.page.waitForFunction(() => document.querySelectorAll('section[aria-label="Previous questions"] details').length === 5, { timeout: 5000 })

    // open the newest day and react to Ivy's answer from the history
    await H.page.evaluate(() => document.querySelector('section[aria-label="Previous questions"] details summary').click())
    await H.page.waitForSelector('section[aria-label="Previous questions"] details[open] button[aria-label="Send 🥹"]')
    await H.page.click('section[aria-label="Previous questions"] details[open] button[aria-label="Send 🥹"]')
    await H.page.waitForFunction(() => document.querySelector('section[aria-label="Previous questions"] details[open] button[aria-label="Remove 🥹"]'), { timeout: 8000 })
    await sleep(500)
    const r = (await db.query(`select reaction from pairplay.daily_responses where user_id = $1 and question_date = current_date - 1`, [ivy.id])).rows[0].reaction
    if (r !== '🥹') throw new Error('the reaction from the history was not stored: ' + r)
    await H.ctx.close()

    const M = await openDevice(hal, { mobile: true, name: 'Hal-mobile' })
    await M.page.goto(`${base}/daily`)
    await wait(M.page, 'Previous days')
    await wait(M.page, 'Your streak')
    await sleep(800)
    if (await M.page.evaluate(() => document.documentElement.scrollWidth > 391)) throw new Error('the daily page scrolls sideways on a phone')
    await shot(M, '103-daily-mobile')
    await M.ctx.close()
  })

  await scenario('Challenges: the list shows what is on today (not the whole pool) and explains the rotation', async () => {
    const kim = await backend.user('Kim')
    const lou = await backend.user('Lou')
    await pair(kim, lou, 'Kim & Lou')
    const count = async (kind) => (await db.query(`select count(*)::int n from pairplay.challenges where kind = $1 and couple_id is null and is_active`, [kind])).rows[0].n
    const [daily, weekly, anytime] = [await count('daily'), await count('weekly'), await count('anytime')]
    if (daily < 90 || weekly < 52) throw new Error(`the pools are too small to rotate for long: ${daily} daily, ${weekly} weekly`)

    const K = await openDevice(kim, { name: 'Kim-challenges' })
    await K.page.goto(`${base}/challenges`)
    await wait(K.page, "Today's daily")
    await K.page.waitForSelector('[data-testid="rotation-note"]')
    const note = await K.page.$eval('[data-testid="rotation-note"]', (e) => e.innerText)
    if (!note.includes(`${daily} daily and ${weekly} weekly`)) throw new Error('the rotation note does not match the pools: ' + note)
    await shot(K, '104-challenges-rotation')

    // the "All" tab holds today's picks and the anytime menu, not a hundred cards
    const tab = (name) => K.page.evaluate((n) => [...document.querySelectorAll('[role="tab"]')].find((t) => new RegExp('^' + n, 'i').test(t.innerText.trim())).click(), name)
    await tab('All')
    await K.page.waitForSelector('main h3')
    await sleep(500)
    const cards = await K.page.$$eval('main h3', (h) => h.length)
    if (cards !== anytime + 2) throw new Error(`expected ${anytime + 2} cards (today's daily, this week's weekly and ${anytime} anytime), got ${cards}`)
    await K.page.select('select', 'daily')
    await sleep(300)
    const dailyCards = await K.page.$$eval('main h3', (h) => h.length)
    if (dailyCards !== 1) throw new Error(`the daily filter should show only today's challenge, got ${dailyCards}`)
    await K.ctx.close()
  })
}
