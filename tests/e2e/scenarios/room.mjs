// Room / multiplayer scenarios: two isolated browsers, real UI, real SQL engine.
import { gameId } from '../../db/harness.js'

export default async function roomScenarios({ backend, PORT, openDevice, wait, click, pickOption, shot, scenario }) {
  const alice = await backend.user('Alice')
  const bob = await backend.user('Bob')
  await alice.c.rpc('create_couple', { p_name: 'Alice & Bob' })
  const inv = await alice.c.rpc('create_invitation')
  await bob.c.rpc('accept_invitation', { p_code: inv.code })
  const gid = (slug) => gameId(backend.db, slug)

  // ------------------------------------------------------------------ LDR Would You Rather
  await scenario('LDR: two devices create/join, sync questions, hide answers, reveal, score, finish', async () => {
    const { code, room_id } = await alice.c.rpc('create_room', { p_game_id: await gid('would-you-rather'), p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
    const A = await openDevice(alice, { name: 'Alice' })
    const B = await openDevice(bob, { mobile: true, name: 'Bob' })

    await A.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(A.page, 'Waiting room')
    await wait(A.page, 'Waiting for your partner')
    await shot(A, '01-ldr-waiting-host')

    await B.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)         // opening the link joins the room
    await wait(B.page, "I'm ready!")
    await wait(A.page, 'Bob')                                           // host sees the partner appear (live sync)
    await shot(B, '02-ldr-waiting-partner')
    await click(B.page, "I'm ready!")
    await wait(A.page, 'Ready')
    await click(A.page, 'Start game')

    // both receive the SAME question
    await wait(A.page, 'Question 1')
    await wait(B.page, 'Question 1')
    const qa = await A.page.$eval('h2', (e) => e.innerText)
    const qb = await B.page.$eval('h2', (e) => e.innerText)
    if (qa !== qb) throw new Error(`questions differ: "${qa}" vs "${qb}"`)
    await shot(A, '03-ldr-question-alice')
    await shot(B, '04-ldr-question-bob-mobile')

    // Alice answers first; Bob must not see her choice, only that she answered
    await pickOption(A.page, 0)
    await click(A.page, 'Lock in my answer')
    await wait(A.page, 'Waiting for Bob')
    await wait(B.page, 'Answered')                                     // presence of the answer, not its content
    const leaked = await B.page.evaluate(() => document.body.innerText.includes('It\'s a match'))
    if (leaked) throw new Error('answer revealed before both submitted')
    await shot(A, '05-ldr-waiting-for-partner')

    // Bob matches → synchronized reveal on both devices
    await pickOption(B.page, 0)
    await click(B.page, 'Lock in my answer')
    await wait(A.page, "It's a match!")
    await wait(B.page, "It's a match!")
    await shot(A, '06-ldr-reveal-match')
    await shot(B, '07-ldr-reveal-match-mobile')
    const scoreA = await A.page.$$eval('ul[aria-label="Players and scores"] [aria-label$="points"]', (els) => els.map((e) => e.innerText))
    if (!scoreA.every((s) => Number(s) === 10)) throw new Error(`expected 10/10 points, got ${scoreA}`)

    // both press Next at the same time → exactly one advance
    await Promise.all([click(A.page, 'Next question'), click(B.page, 'Next question')])
    await wait(A.page, 'Question 2')
    await wait(B.page, 'Question 2')

    // mismatch round
    await pickOption(A.page, 0)
    await click(A.page, 'Lock in my answer')
    await pickOption(B.page, 1)
    await click(B.page, 'Lock in my answer')
    await wait(A.page, 'Different picks')
    await click(A.page, 'Next question')

    // last round, then results
    await wait(A.page, 'Question 3')
    await wait(B.page, 'Question 3')
    await pickOption(A.page, 1)
    await click(A.page, 'Lock in my answer')
    await pickOption(B.page, 1)
    await click(B.page, 'Lock in my answer')
    await wait(A.page, "It's a match!")
    await click(B.page, 'See results')
    await wait(A.page, 'Game complete!', 25000)                         // Alice never clicked; Bob's advance synced to her
    await wait(B.page, 'Game complete!')
    await wait(A.page, 'Compatibility')
    await wait(A.page, '67%')                                           // 2 of 3 matched
    await shot(A, '08-ldr-results')
    await shot(B, '09-ldr-results-mobile')

    const state = await alice.c.rpc('get_room_state', { p_room_id: room_id })
    if (state.room.status !== 'completed') throw new Error('room not completed in DB')
    await A.ctx.close()
    await B.ctx.close()
  })

  // ------------------------------------------------------------------ guess_subject with judge
  await scenario('LDR: Who Knows Who Better: subject judges free-text guess', async () => {
    const { code } = await alice.c.rpc('create_room', { p_game_id: await gid('who-knows-who-better'), p_mode: 'ldr', p_settings: { rounds: 3, category: 'food', timer: 0 } })
    await bob.c.rpc('join_room', { p_code: code })
    const A = await openDevice(alice, { name: 'Alice' })
    const B = await openDevice(bob, { name: 'Bob' })
    await bob.c.rpc('set_ready', { p_room_id: (await alice.c.rpc('join_room', { p_code: code })).room_id, p_ready: true })
    await A.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await B.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(A.page, 'Start game')
    await click(A.page, 'Start game')
    await wait(A.page, 'Answer honestly about yourself')                 // Alice is the star of round 1
    await wait(B.page, "Guess Alice's answer")
    await shot(B, '10-wkwb-guesser')
    await A.page.type('textarea', 'Tacos')
    await click(A.page, 'Lock in my answer')
    await B.page.type('textarea', 'tacos!')
    await click(B.page, 'Lock in my answer')
    await wait(A.page, "Was Bob's guess right?")
    await wait(B.page, 'Waiting for Alice to decide')                    // guesser cannot judge
    await shot(A, '11-wkwb-judge')
    await click(A.page, 'Spot on!')
    await wait(B.page, 'Spot on!')
    await click(B.page, 'Next question')
    await wait(A.page, 'Question 2')
    await wait(B.page, "Answer honestly about yourself")                 // roles swap: Bob is now the star
    await A.ctx.close()
    await B.ctx.close()
  })

  // ------------------------------------------------------------------ together mode
  await scenario('Together: pass-the-phone hides answers; no second account', async () => {
    const { code } = await alice.c.rpc('create_room', { p_game_id: await gid('would-you-rather'), p_mode: 'together', p_guest_name: 'Sam', p_settings: { rounds: 3 } })
    const A = await openDevice(alice, { mobile: true, name: 'Alice(shared phone)' })
    await A.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(A.page, 'Together mode')
    await wait(A.page, 'Sam')
    await shot(A, '12-together-waiting')
    await click(A.page, 'Start game')
    await wait(A.page, 'Pass the phone to')
    // regression: the gate button must stay readable on hover (it once turned dark purple with purple text)
    const gate = await A.page.waitForSelector('button[data-autofocus]')
    await gate.hover()
    await new Promise((r) => setTimeout(r, 400))   // let the 150ms hover transition finish
    const colors = await gate.evaluate((b) => { const c = getComputedStyle(b); return { bg: c.backgroundColor, fg: c.color } })
    const light = (rgb) => rgb.match(/\d+/g).slice(0, 3).every((n) => Number(n) > 200)
    if (!light(colors.bg)) throw new Error(`pass-phone button background is dark on hover: ${colors.bg}`)
    if (colors.fg === colors.bg) throw new Error('button text is invisible on hover')
    await shot(A, '13-together-pass-phone')
    await click(A.page, "I'm Alice")
    await wait(A.page, 'Lock in my answer')
    const qText = await A.page.$eval('h2', (e) => e.innerText)
    await pickOption(A.page, 0)
    await click(A.page, 'Lock in my answer')
    await wait(A.page, 'Pass the phone to')                              // gate again for Sam, Alice's pick is not on screen
    const stillThere = await A.page.evaluate(() => document.body.innerText.includes('Lock in my answer'))
    if (stillThere) throw new Error('second player could see the answer screen without acknowledging the gate')
    await click(A.page, "I'm Sam")
    // wait for the gate to be fully gone: picking while it animates out can hit the outgoing screen (test race, not an app bug)
    await A.page.waitForFunction(() => !document.body.innerText.includes('Pass the phone to'), { timeout: 8000 })
    await new Promise((r) => setTimeout(r, 500))
    // pick, and retry if the click landed on the outgoing screen (the lock-in button stays disabled until an option is chosen)
    for (let attempt = 0; attempt < 4; attempt++) {
      await pickOption(A.page, 0)
      const armed = await A.page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /lock in my answer/i.test(b.innerText) && !b.disabled), { timeout: 2000 }).then(() => true, () => false)
      if (armed) break
    }
    await click(A.page, 'Lock in my answer')
    await wait(A.page, "It's a match!")
    await shot(A, '14-together-reveal')
    if (!qText) throw new Error('no question')
    await A.ctx.close()
  })

  // ------------------------------------------------------------------ truth or dare
  await scenario('LDR: Truth or Dare turns, free skip and completion', async () => {
    const { code, room_id } = await alice.c.rpc('create_room', { p_game_id: await gid('truth-or-dare'), p_mode: 'ldr', p_settings: { rounds: 3 } })
    await bob.c.rpc('join_room', { p_code: code })
    await bob.c.rpc('set_ready', { p_room_id: room_id, p_ready: true })
    await alice.c.rpc('start_game', { p_room_id: room_id })
    const A = await openDevice(alice, { name: 'Alice' })
    const B = await openDevice(bob, { mobile: true, name: 'Bob' })
    await A.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await B.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(A.page, 'Truth or dare?')
    await wait(B.page, 'Waiting for Alice to choose')
    await shot(A, '15-td-pick')
    await click(A.page, 'Dare', { exact: false })
    await wait(A.page, 'DARE')
    await wait(B.page, 'DARE')
    await shot(B, '16-td-dare-partner-view')
    await click(A.page, 'Done!')
    await wait(B.page, 'Nicely done')
    await click(B.page, 'Next turn')
    await wait(B.page, 'Truth or dare?')                                  // turn switched to Bob
    await click(B.page, 'Truth')
    await click(B.page, 'Skip, no penalty')                               // free skip → no penalty
    await wait(A.page, 'Skipped, totally fine')
    await A.ctx.close()
    await B.ctx.close()
  })

  // ------------------------------------------------------------------ timer / timeout
  await scenario('Trivia timer: a round closes when time runs out and reveals only the answers given', async () => {
    const { code, room_id } = await alice.c.rpc('create_room', { p_game_id: await gid('couple-trivia'), p_mode: 'ldr', p_settings: { rounds: 3, timer: 5 } })
    await bob.c.rpc('join_room', { p_code: code })
    await bob.c.rpc('set_ready', { p_room_id: room_id, p_ready: true })
    await alice.c.rpc('start_game', { p_room_id: room_id })
    const A = await openDevice(alice, { name: 'Alice' })
    const B = await openDevice(bob, { mobile: true, name: 'Bob' })
    await A.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await B.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(A.page, 'Question 1')
    await wait(B.page, 'Question 1')
    await pickOption(A.page, 0)
    await click(A.page, 'Lock in my answer')                           // Bob never answers
    await shot(A, '18-trivia-timer')
    await wait(A.page, 'Correct answer', 25000)                        // the countdown ended and the server closed the round
    await wait(B.page, 'Correct answer', 25000)
    await wait(B.page, 'No answer in time')                            // Bob's missing answer is shown honestly
    await shot(B, '19-trivia-timeout-reveal')
    await A.ctx.close()
    await B.ctx.close()
  })

  // ------------------------------------------------------------------ security in the browser
  await scenario('A stranger cannot open someone else\'s room', async () => {
    const eve = await backend.user('Eve')
    const { code } = await alice.c.rpc('create_room', { p_game_id: await gid('this-or-that'), p_mode: 'ldr', p_settings: { rounds: 3 } })
    const E = await openDevice(eve, { name: 'Eve' })
    await E.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(E.page, "Can't open this room")
    await shot(E, '17-stranger-blocked')
    const leaked = await E.page.evaluate(() => /This or That|Waiting room/.test(document.body.innerText))
    if (leaked) throw new Error('stranger saw room content')
    await E.ctx.close()
  })

  // ------------------------------------------------------------------ reconnect
  await scenario('Reconnect: a refreshed device resumes mid-game exactly where it was', async () => {
    const { code, room_id } = await alice.c.rpc('create_room', { p_game_id: await gid('this-or-that'), p_mode: 'ldr', p_settings: { rounds: 3 } })
    await bob.c.rpc('join_room', { p_code: code })
    await bob.c.rpc('set_ready', { p_room_id: room_id, p_ready: true })
    await alice.c.rpc('start_game', { p_room_id: room_id })
    const B = await openDevice(bob, { name: 'Bob' })
    await B.page.goto(`http://127.0.0.1:${PORT}/room/${code}`)
    await wait(B.page, 'Question 1')
    await pickOption(B.page, 0)
    await click(B.page, 'Lock in my answer')
    await wait(B.page, 'Waiting for Alice')
    await B.page.reload()                                                 // simulates a dropped connection / closed tab
    await wait(B.page, 'Question 1')
    await wait(B.page, 'Waiting for Alice')                               // still shows that Bob already answered
    await B.page.setOfflineMode(true)
    await new Promise((r) => setTimeout(r, 1200))
    await B.page.setOfflineMode(false)
    const s = await alice.c.rpc('get_room_state', { p_room_id: room_id })
    const round = s.rounds[0]
    await alice.c.rpc('submit_answer', { p_round_id: round.id, p_player_id: s.players[0].id, p_option_id: round.question.options[0].id })
    await wait(B.page, 'It\'s a match!', 20000)                           // polling brought the reveal back after the outage
    await B.ctx.close()
  })
}
