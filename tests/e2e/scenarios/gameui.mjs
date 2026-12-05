// In-game guidance: every game explains itself and says what to do right now; plus two regressions
// (a selection thrown away by a refresh, and a lock-in button hidden behind the reaction bar).
import { gameId } from '../../db/harness.js'

export default async function gameUiScenarios({ backend, PORT, openDevice, wait, click, pickOption, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const db = backend.db
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const banner = (page) => page.$eval('[data-testid="now-banner"]', (e) => e.innerText)
  const waitBanner = (page, text, timeout = 15000) => page.waitForFunction((t) => document.querySelector('[data-testid="now-banner"]')?.innerText.includes(t), { timeout }, text)
  const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > 391)
  /** Is the element the topmost thing at its own centre (not hidden behind a bar)? */
  const uncovered = (page, label) => page.evaluate((l) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.toLowerCase().includes(l.toLowerCase()))
    const r = b.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return b.contains(hit)
  }, label)

  /** two connected users in a fresh long-distance room, both on their devices, game started */
  const ldrGame = async (slug, a, b, { mobileA = true } = {}) => {
    const { code, room_id } = await a.c.rpc('create_room', { p_game_id: await gameId(db, slug), p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
    const A = await openDevice(a, { mobile: mobileA, name: a.name + '-' + slug })
    const B = await openDevice(b, { name: b.name + '-' + slug })
    await A.page.goto(`${base}/room/${code}`)
    await B.page.goto(`${base}/room/${code}`)
    await wait(B.page, "I'm ready!")
    await click(B.page, "I'm ready!")
    await A.page.waitForFunction(() => [...document.querySelectorAll('button')].some((x) => /start game/i.test(x.innerText) && !x.disabled), { timeout: 20000 })
    await click(A.page, 'Start game')
    await wait(A.page, 'Question 1').catch(() => wait(A.page, 'Turn 1'))
    return { A, B, code, room_id }
  }
  const couple = async (x, y) => {
    const a = await backend.user(x)
    const b = await backend.user(y)
    await a.c.rpc('create_couple', { p_name: `${x} & ${y}` })
    const inv = await a.c.rpc('create_invitation')
    await b.c.rpc('accept_invitation', { p_code: inv.code })
    return [a, b]
  }

  await scenario('Every game in the library explains itself and tells you what to do on its first turn', async () => {
    const host = await backend.user('Ria')
    const games = (await db.query(`select id, slug, title, engine from pairplay.games where is_active and engine <> 'challenges' order by engine, sort_order`)).rows
    const D = await openDevice(host, { mobile: true, name: 'Ria-all' })
    const problems = []
    for (const g of games) {
      try {
        const { code } = await host.c.rpc('create_room', { p_game_id: g.id, p_mode: 'together', p_guest_name: 'Sam', p_settings: { rounds: 3 } })
        await D.page.goto(`${base}/room/${code}`)
        await D.page.waitForSelector('section[aria-label="How to play"] ol li', { timeout: 15000 })
        const steps = await D.page.$$eval('section[aria-label="How to play"] ol li', (l) => l.length)
        const text = await D.page.$eval('section[aria-label="How to play"]', (e) => e.innerText)
        if (steps !== 3 || !/points/i.test(text)) throw new Error(`waiting room guide has ${steps} steps`)
        await click(D.page, 'Start game')
        // either the pass-the-phone gate (its title is styled uppercase, so look for its button) or the instruction itself
        await D.page.waitForSelector('button[data-autofocus], [data-testid="now-banner"]', { timeout: 15000 })
        if (await D.page.$('button[data-autofocus]')) await D.page.evaluate(() => document.querySelector('button[data-autofocus]').click())
        await D.page.waitForSelector('[data-testid="now-banner"]', { timeout: 15000 })
        const phases = await D.page.$$eval('ol[aria-label="Round steps"] li', (l) => ({ n: l.length, now: l.filter((x) => x.getAttribute('aria-current') === 'step').length }))
        if (phases.n !== 3 || phases.now !== 1) throw new Error('round steps are wrong: ' + JSON.stringify(phases))
        const say = await banner(D.page)
        if (say.trim().length < 20) throw new Error('no clear instruction: ' + say)
        if (!(await D.page.$('button[aria-label="How to play"]'))) throw new Error('no How to play button')
        await sleep(250)
        if (await sideways(D.page)) throw new Error('scrolls sideways on a phone')
        if (['would-you-rather', 'couple-trivia', 'who-knows-who-better', 'memory-lane', 'deep-talk', 'love-language-quiz', 'truth-or-dare'].includes(g.slug)) await shot(D, `110-game-${g.engine}`)
      } catch (e) {
        problems.push(`${g.slug}: ${e.message}`)
      }
    }
    if (problems.length) throw new Error(`${problems.length} of ${games.length} games have problems:\n` + problems.join('\n'))
    await D.ctx.close()
  })

  await scenario('How to play: open from the top bar at any moment, with a dot until you have opened it once', async () => {
    const [a, b] = await couple('Uma', 'Vic')
    const { A, B } = await ldrGame('who-knows-who-better', a, b)
    await A.page.waitForSelector('button[aria-label="How to play"] [data-new]')           // the dot invites a first look
    await A.page.click('button[aria-label="How to play"]')
    await A.page.waitForSelector('[role="dialog"]')
    await wait(A.page, 'While you play')
    await wait(A.page, 'The star judges')
    await wait(A.page, 'Skip, no penalty')
    await shot(A, '111-how-to-play-sheet')
    await click(A.page, 'Back to the game')
    await A.page.waitForSelector('[role="dialog"]', { hidden: true })
    await A.page.reload()
    await wait(A.page, 'Question 1')
    if (await A.page.$('button[aria-label="How to play"] [data-new]')) throw new Error('the dot came back after the guide was opened')
    await A.page.click('button[aria-label="How to play"]')
    await wait(A.page, 'How to play Who Knows Who Better')
    await A.page.keyboard.press('Escape')
    await A.page.waitForSelector('[role="dialog"]', { hidden: true })

    // roles are unmistakable
    await waitBanner(A.page, 'This question is about you')
    await wait(A.page, 'About you')
    await waitBanner(B.page, 'Guess what Uma says')
    await wait(B.page, 'Your guess')
    await shot(B, '112-guesser-view')
    await A.ctx.close()
    await B.ctx.close()
  })

  await scenario('Phone: your pick stays selected when your partner locks in, and the lock button is never hidden', async () => {
    const [a, b] = await couple('Wes', 'Xia')
    const { A, B, room_id } = await ldrGame('would-you-rather', a, b)
    await waitBanner(A.page, 'Pick one in secret')
    const floating = await A.page.evaluate(() => getComputedStyle([...document.querySelectorAll('button')].find((x) => /lock in my answer/i.test(x.innerText)).parentElement).position)
    if (floating === 'sticky') throw new Error('before anything is picked, the lock button should not float over the question')
    await pickOption(A.page, 0)
    if (!(await uncovered(A.page, 'Lock in my answer'))) throw new Error('the lock-in button is hidden behind something (reaction bar?)')
    await shot(A, '113-pick-ready-mobile')

    // the partner locks in on the other device: Wes's room refreshes, his selection must survive
    const st = await b.c.rpc('get_room_state', { p_room_id: room_id })
    const round = st.rounds.find((r) => r.round_no === st.room.current_round)
    const me = st.players.find((p) => p.controller_id === b.id)
    await b.c.rpc('submit_answer', { p_round_id: round.id, p_player_id: me.id, p_option_id: round.question.options[0].id })
    await wait(A.page, 'Answered', 15000)                                           // the refresh arrived
    await sleep(500)
    const picked = await A.page.$$eval('[role=radio]', (els) => els.map((e) => e.getAttribute('aria-checked')))
    if (picked[0] !== 'true') throw new Error('the selection was thrown away by the refresh: ' + picked.join(','))
    await click(A.page, 'Lock in my answer')
    await wait(A.page, "It's a match!")
    await waitBanner(A.page, 'Revealed')
    await waitBanner(A.page, 'Next question')
    if (!(await uncovered(A.page, 'Next question'))) throw new Error('the next button is hidden behind something')
    await shot(A, '114-reveal-mobile')
    await A.ctx.close()
    await B.ctx.close()
  })

  await scenario('Truth or Dare spells out each turn: choose, do it, then pass on', async () => {
    const [a, b] = await couple('Yan', 'Zed')
    const { A, B } = await ldrGame('truth-or-dare', a, b)
    await waitBanner(A.page, 'choose a card')
    await waitBanner(B.page, 'Waiting for Yan to choose')
    await wait(A.page, 'Do a little action')
    await shot(A, '115-truth-dare-pick-mobile')
    await click(A.page, 'Truth')
    await waitBanner(A.page, 'Answer the truth')
    await waitBanner(A.page, 'then tap Answered')
    await waitBanner(B.page, 'Yan is answering')
    if (!(await uncovered(A.page, 'Answered ✅'))) throw new Error('the Answered button is hidden')
    await shot(A, '116-truth-card-mobile')
    await click(A.page, 'Answered ✅')
    await waitBanner(B.page, 'Card finished')
    await waitBanner(B.page, 'Next turn')
    await A.ctx.close()
    await B.ctx.close()
  })

  await scenario('Judging: only the star decides, and the other person is told to wait', async () => {
    const [a, b] = await couple('Abe', 'Bea')
    const { A, B } = await ldrGame('memory-lane', a, b)
    await waitBanner(A.page, 'Write what you remember')
    await A.page.type('textarea', 'We met by the sea')
    await click(A.page, 'Lock in my answer')
    await waitBanner(A.page, 'Locked in! Waiting for Bea')
    await waitBanner(B.page, 'Write what you remember')
    await B.page.waitForSelector('textarea')
    await B.page.type('textarea', 'We met at a fiesta')
    await click(B.page, 'Lock in my answer')
    await waitBanner(A.page, 'Decide together')
    await waitBanner(B.page, 'Decide together')
    await wait(A.page, 'Do your memories match?')
    await shot(A, '117-decide-mobile')
    await click(B.page, 'Yes, a match')
    await waitBanner(A.page, 'Revealed')
    await A.ctx.close()
    await B.ctx.close()
  })
}
