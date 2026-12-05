// In-game chat: two real browsers in one long-distance room, real UI, real SQL.
// A computer gets a chat panel beside the game; a phone gets a chat box docked at the bottom.
import fs from 'node:fs'
import path from 'node:path'
import { gameId } from '../../db/harness.js'

export default async function chatScenarios({ backend, PORT, openDevice, wait, click, pickOption, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const ana = await backend.user('Ana')
  const ben = await backend.user('Ben')
  await ana.c.rpc('create_couple', { p_name: 'Ana & Ben' })
  const inv = await ana.c.rpc('create_invitation')
  await ben.c.rpc('accept_invitation', { p_code: inv.code })
  const room = async (slug) => (await ana.c.rpc('create_room', { p_game_id: await gameId(backend.db, slug), p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })).code

  const PANEL = 'aside[aria-label="Chat panel"]'
  const DOCK = '[data-testid="chat-dock"]'
  const textIn = (page, sel, text, timeout = 20000) => page.waitForFunction((s, t) => document.querySelector(s)?.innerText.includes(t), { timeout }, sel, text)
  const logHas = (page, text, timeout = 20000) => textIn(page, '[role="log"]', text, timeout)
  const sayIn = async (page, label, text) => {
    await page.click(`input[aria-label="${label}"]`)
    await page.keyboard.type(text, { delay: 12 })
    await page.keyboard.press('Enter')
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  /** Is this button the topmost thing at its own centre, and fully above the chat box? */
  const reachable = (page, label) => page.evaluate((l, dockSel) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.innerText.toLowerCase().includes(l.toLowerCase()))
    const r = b.getBoundingClientRect()
    const dock = document.querySelector(dockSel)?.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return { top: b.contains(hit), aboveDock: !dock || r.bottom <= dock.top + 1 }
  }, label, DOCK)
  const sidewaysPhone = (page) => page.evaluate(() => document.documentElement.scrollWidth > 391)

  await scenario('Chat box while playing: a panel beside the game on a computer, a docked box on a phone', async () => {
    const code = await room('would-you-rather')
    const A = await openDevice(ana, { name: 'Ana-chat' })
    const B = await openDevice(ben, { mobile: true, name: 'Ben-chat' })
    await A.page.goto(`${base}/room/${code}`)
    await wait(A.page, 'Waiting room')
    if (await A.page.$(`${PANEL}, ${DOCK}, button[aria-label^="Open chat"]`)) throw new Error('chat should wait until the partner has joined')
    await B.page.goto(`${base}/room/${code}`)
    await wait(B.page, "I'm ready!")

    // both get a chat box without opening anything
    await A.page.waitForSelector(PANEL, { timeout: 20000 })
    await B.page.waitForSelector(DOCK, { timeout: 20000 })
    await textIn(A.page, PANEL, 'Say something sweet')
    await textIn(A.page, PANEL, 'Chat with Ben')
    const ready = await reachable(B.page, "I'm ready!")
    if (!ready.top || !ready.aboveDock) throw new Error('the chat box covers the ready button: ' + JSON.stringify(ready))

    await sayIn(A.page, 'Message', 'Hi Ben, ready to lose?')
    await logHas(A.page, 'Hi Ben, ready to lose?')

    // Ben sees it right in the box at the bottom, with a "new" count (no pop-up bubble needed)
    await textIn(B.page, DOCK, 'Hi Ben, ready to lose?')
    await textIn(B.page, DOCK, '1 new')
    await B.page.waitForSelector('button[aria-label="Open chat, 1 new message"]')
    if (await B.page.$('button[aria-label^="New message from"]')) throw new Error('a phone with the chat box should not also pop a preview')
    await shot(B, '86-chat-dock-mobile')

    // typing a reply in the box never loses the keyboard; sending it marks the chat as read
    await B.page.click('input[aria-label="Type a message"]')
    await B.page.evaluate(() => { window.__blurs = 0; document.querySelector('input[aria-label="Type a message"]').addEventListener('blur', () => { window.__blurs++ }) })
    await B.page.keyboard.type('Never! Bring it on', { delay: 20 })
    const blurs = await B.page.evaluate(() => window.__blurs)
    if (blurs) throw new Error(`typing in the chat box lost focus ${blurs} times`)
    await B.page.keyboard.press('Enter')
    await textIn(B.page, DOCK, 'You: Never! Bring it on')
    if ((await B.page.$eval('input[aria-label="Type a message"]', (el) => el.value)) !== '') throw new Error('the box was not cleared after sending')
    await B.page.waitForSelector('button[aria-label="Open chat"]', { timeout: 5000 })
    await logHas(A.page, 'Never! Bring it on')

    // tapping the latest messages opens the whole conversation, with quick replies
    await B.page.click('button[aria-label="Show the whole chat"]')
    await B.page.waitForSelector('[role="dialog"][aria-label="Game chat"] input[aria-label="Message"]')
    await sleep(700)
    await textIn(B.page, '[role="dialog"][aria-label="Game chat"]', 'Hi Ben, ready to lose?')
    await B.page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.innerText.includes('Good luck!')).click())
    await logHas(A.page, 'Good luck!')
    await shot(B, '87-chat-sheet-mobile')
    await B.page.keyboard.press('Escape')
    await B.page.waitForSelector('[role="dialog"][aria-label="Game chat"]', { hidden: true, timeout: 5000 })
    if (await sidewaysPhone(B.page)) throw new Error('the room scrolls sideways on a phone')

    // on a computer the panel can be hidden; then new messages are flagged and previewed, and one tap brings it back
    await shot(A, '88-chat-panel-desktop')
    await A.page.click('button[aria-label="Hide chat"]')
    await A.page.waitForSelector(PANEL, { hidden: true, timeout: 5000 })
    await sayIn(B.page, 'Type a message', 'one more from Ben')
    await A.page.waitForSelector('button[aria-label="Open chat, 1 new message"]', { timeout: 20000 })
    await wait(A.page, 'one more from Ben')                                            // the little preview
    await A.page.click('button[aria-label^="Open chat"]')
    await A.page.waitForSelector(PANEL, { timeout: 5000 })
    await A.page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Message', { timeout: 5000 })
    await A.page.waitForSelector('button[aria-label="Open chat"]', { timeout: 5000 })

    // a refreshed device still has the whole conversation
    await A.page.reload()
    await wait(A.page, 'Waiting room')
    await A.page.waitForSelector(PANEL, { timeout: 20000 })
    await A.page.waitForFunction(() => /Hi Ben[\s\S]*Never! Bring it on[\s\S]*Good luck![\s\S]*one more from Ben/.test(document.querySelector('[role="log"]')?.innerText || ''), { timeout: 15000 })

    // during the game: reactions live in the chat box, and the answer button sits above it
    await click(B.page, "I'm ready!")
    await wait(A.page, 'Ready')
    await click(A.page, 'Start game')
    await wait(B.page, 'Question 1')
    await B.page.waitForSelector(DOCK)
    if (await B.page.$('[aria-label="Send a reaction"]')) throw new Error('reactions should be tucked behind the smiley')
    await B.page.click('button[aria-label="Reactions"]')
    await B.page.waitForSelector(`${DOCK} [aria-label="Send a reaction"] button[aria-label="Send ❤️"]`)
    await B.page.click(`${DOCK} button[aria-label="Send ❤️"]`)
    await pickOption(B.page, 0)
    await sleep(500)
    const lock = await reachable(B.page, 'Lock in my answer')
    if (!lock.top || !lock.aboveDock) throw new Error('the chat box covers the answer button: ' + JSON.stringify(lock))
    await shot(B, '89-chat-in-game-mobile')
    await B.page.click('button[aria-label="Reactions"]')
    await A.page.waitForSelector(`${PANEL} [aria-label="Send a reaction"]`)
    await shot(A, '89b-chat-in-game-desktop')
    await A.ctx.close()
    await B.ctx.close()
  })

  await scenario('Typing in the chat survives your partner moving to the next question (the answer box does not steal it)', async () => {
    const code = await room('deep-talk')
    const A = await openDevice(ana, { name: 'Ana-type' })
    const B = await openDevice(ben, { mobile: true, name: 'Ben-type' })
    await A.page.goto(`${base}/room/${code}`)
    await B.page.goto(`${base}/room/${code}`)
    await wait(B.page, "I'm ready!")
    await click(B.page, "I'm ready!")
    await A.page.waitForFunction(() => [...document.querySelectorAll('button')].some((x) => /start game/i.test(x.innerText) && !x.disabled), { timeout: 20000 })
    await click(A.page, 'Start game')
    const answer = async (page, text) => {
      await page.waitForSelector('textarea', { timeout: 15000 })
      await page.type('textarea', text)
      await click(page, 'Lock in my answer')
    }
    await answer(A.page, 'Ana answers one')
    await answer(B.page, 'Ben answers one')
    await wait(A.page, 'Ben answers one')
    await wait(B.page, 'Ana answers one')

    // Ben is typing a chat message when Ana moves on
    await B.page.click('input[aria-label="Type a message"]')
    await B.page.keyboard.type('wait, I have more to say', { delay: 10 })
    await click(A.page, 'Next question')
    await wait(B.page, 'Question 2', 20000)
    await B.page.waitForSelector('textarea', { timeout: 15000 })
    await sleep(600)
    await B.page.keyboard.type(' about that')
    const state = await B.page.evaluate(() => ({ chat: document.querySelector('input[aria-label="Type a message"]').value, answer: document.querySelector('textarea').value, focused: document.activeElement?.getAttribute('aria-label') }))
    if (state.chat !== 'wait, I have more to say about that' || state.answer !== '' || state.focused !== 'Type a message') throw new Error('the new question stole the typing: ' + JSON.stringify(state))

    // the same on a computer, typing in the side panel
    await B.page.keyboard.press('Enter')
    await answer(A.page, 'Ana answers two')
    await answer(B.page, 'Ben answers two')
    await wait(A.page, 'Ben answers two')
    await A.page.click(`${PANEL} input[aria-label="Message"]`)
    await A.page.keyboard.type('hold on', { delay: 10 })
    await click(B.page, 'Next question')
    await wait(A.page, 'Question 3', 20000)
    await A.page.waitForSelector('textarea', { timeout: 15000 })
    await sleep(600)
    await A.page.keyboard.type(' please')
    const desk = await A.page.evaluate(() => ({ chat: document.querySelector('aside[aria-label="Chat panel"] input[aria-label="Message"]').value, answer: document.querySelector('textarea').value }))
    if (desk.chat !== 'hold on please' || desk.answer !== '') throw new Error('the new question stole the typing on the computer: ' + JSON.stringify(desk))
    // ...and when you are not typing anywhere, a new question still puts the cursor in the answer box
    await B.page.waitForSelector('textarea')
    await B.page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA', { timeout: 5000 })
    await A.ctx.close()
    await B.ctx.close()
  })

  await scenario('Chat: not offered in Together mode (one shared phone)', async () => {
    const t = await ana.c.rpc('create_room', { p_game_id: await gameId(backend.db, 'would-you-rather'), p_mode: 'together', p_guest_name: 'Sam', p_settings: { rounds: 3, timer: 0 } })
    for (const mobile of [true, false]) {
      const A = await openDevice(ana, { mobile, name: 'Ana-together' })
      await A.page.goto(`${base}/room/${t.code}`)
      await wait(A.page, 'Sam')
      await sleep(2000)
      if (await A.page.$(`${PANEL}, ${DOCK}, button[aria-label^="Open chat"]`)) throw new Error('Together mode must not show a chat')
      await A.ctx.close()
    }
  })

  await scenario('Chat: if the database update has not been run, the room says so instead of silently hiding the box', async () => {
    const code = await room('this-or-that')
    await ben.c.rpc('join_room', { p_code: code })
    await backend.db.exec('drop function pairplay.list_room_messages(uuid, int)')
    try {
      const B = await openDevice(ben, { mobile: true, name: 'Ben-nochat' })
      await B.page.goto(`${base}/room/${code}`)
      await wait(B.page, 'The chat box needs a one-time database update (migration 13)')
      if (await B.page.$(`${DOCK}, button[aria-label^="Open chat"]`)) throw new Error('no chat box should be shown without the database update')
      await B.ctx.close()
    } finally {
      await backend.db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../../supabase/migrations/20240101000013_room_chat.sql'), 'utf8'))
    }
  })
}
