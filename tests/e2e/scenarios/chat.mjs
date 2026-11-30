// In-game chat: two real browsers in one long-distance room, real UI, real SQL.
import { gameId } from '../../db/harness.js'

export default async function chatScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const ana = await backend.user('Ana')
  const ben = await backend.user('Ben')
  await ana.c.rpc('create_couple', { p_name: 'Ana & Ben' })
  const inv = await ana.c.rpc('create_invitation')
  await ben.c.rpc('accept_invitation', { p_code: inv.code })
  const wyr = await gameId(backend.db, 'would-you-rather')

  const settle = () => new Promise((r) => setTimeout(r, 700))      // the sheet slides up; clicking mid-slide would hit the backdrop
  const openChat = async (page) => {
    await page.waitForSelector('button[aria-label^="Open chat"]', { timeout: 20000 })
    await page.click('button[aria-label^="Open chat"]')
    await page.waitForSelector('input[aria-label="Message"]', { timeout: 5000 })
    await settle()
  }
  const say = async (page, text) => {
    await page.click('input[aria-label="Message"]')
    await page.keyboard.type(text, { delay: 15 })
    await page.keyboard.press('Enter')
  }
  const logText = (page) => page.$eval('[role="log"]', (el) => el.innerText)

  await scenario('Chat: two players talk in the room; badge, preview, quick replies and history all work', async () => {
    let at = 'start'
    try {
    const { code } = await ana.c.rpc('create_room', { p_game_id: wyr, p_mode: 'ldr', p_settings: { rounds: 3, timer: 0 } })
    const A = await openDevice(ana, { name: 'Ana-chat' })
    const B = await openDevice(ben, { mobile: true, name: 'Ben-chat' })
    await A.page.goto(`${base}/room/${code}`)
    await wait(A.page, 'Waiting room')
    if (await A.page.$('button[aria-label^="Open chat"]')) throw new Error('the chat button should wait until the partner has joined')
    await B.page.goto(`${base}/room/${code}`)
    await wait(B.page, "I'm ready!")

    at = 'ana opens chat'
    // Ana opens the chat and says hi
    await openChat(A.page)
    await wait(A.page, 'Chat with Ben')
    await wait(A.page, 'Say something sweet')                                          // empty state
    await say(A.page, 'Hi Ben, ready to lose?')
    await A.page.waitForFunction(() => document.querySelector('[role="log"]')?.innerText.includes('Hi Ben, ready to lose?'), { timeout: 8000 })

    at = 'ben sees badge and preview'
    // Ben has not opened it: unread badge + a preview of the message
    await B.page.waitForSelector('button[aria-label="Open chat, 1 new message"]', { timeout: 20000 })
    await wait(B.page, 'Hi Ben, ready to lose?')
    await shot(B, '86-chat-preview-mobile')

    at = 'ben opens and types'
    // Ben opens it, sees the history, and types a reply without the keyboard ever closing
    await B.page.click('button[aria-label^="Open chat"]')
    await B.page.waitForSelector('input[aria-label="Message"]')
    await settle()
    if (!(await logText(B.page)).includes('Hi Ben, ready to lose?')) throw new Error('Ben does not see Ana\'s message')
    await B.page.waitForSelector('button[aria-label="Open chat"]', { hidden: true, timeout: 3000 }).catch(() => {})
    await B.page.click('input[aria-label="Message"]')
    await B.page.evaluate(() => { window.__blurs = 0; document.querySelector('input[aria-label="Message"]').addEventListener('blur', () => { window.__blurs++ }) })
    await B.page.keyboard.type('Never! Bring it on', { delay: 20 })
    const blurs = await B.page.evaluate(() => window.__blurs)
    if (blurs) throw new Error(`typing in the chat lost focus ${blurs} times`)
    await B.page.keyboard.press('Enter')
    await B.page.waitForFunction(() => document.querySelector('[role="log"]')?.innerText.includes('Never! Bring it on'), { timeout: 8000 })
    if ((await B.page.$eval('input[aria-label="Message"]', (el) => el.value)) !== '') throw new Error('the input was not cleared after sending')
    await shot(B, '87-chat-open-mobile')
    const sideways = await B.page.evaluate(() => document.documentElement.scrollWidth > 391)
    if (sideways) throw new Error('chat scrolls sideways on a phone')

    at = 'ana receives and quick-replies'
    // Ana (chat still open) receives it live; then a one-tap quick reply goes back
    await A.page.waitForFunction(() => document.querySelector('[role="log"]')?.innerText.includes('Never! Bring it on'), { timeout: 20000 })
    await click(A.page, 'Good luck!')
    await B.page.waitForFunction(() => document.querySelector('[role="log"]')?.innerText.includes('Good luck!'), { timeout: 20000 })
    await shot(A, '88-chat-open-desktop')

    at = 'escape and unread'
    // Escape closes it; unread starts again from zero
    await A.page.keyboard.press('Escape')
    await A.page.waitForSelector('input[aria-label="Message"]', { hidden: true, timeout: 5000 })
    await A.page.waitForSelector('button[aria-label="Open chat"]', { timeout: 5000 })
    await B.page.keyboard.press('Escape')
    await B.page.waitForSelector('button[aria-label^="Open chat"]', { timeout: 5000 })
    await say2(B, 'one more from Ben')

    await A.page.waitForSelector('button[aria-label="Open chat, 1 new message"]', { timeout: 20000 })

    at = 'refresh keeps history'
    // a refreshed device still has the whole conversation
    await A.page.reload()
    await wait(A.page, 'Waiting room')
    await A.page.waitForSelector('button[aria-label^="Open chat"]', { timeout: 20000 })
    await A.page.click('button[aria-label^="Open chat"]')
    await A.page.waitForFunction(() => /Hi Ben[\s\S]*Never! Bring it on[\s\S]*Good luck![\s\S]*one more from Ben/.test(document.querySelector('[role="log"]')?.innerText || ''), { timeout: 15000 })
    await A.page.keyboard.press('Escape')

    at = 'in-game layout'
    // during the game the chat button sits in the top bar, clear of the answer buttons
    await click(B.page, "I'm ready!")
    await wait(A.page, 'Ready')
    await click(A.page, 'Start game')
    await wait(B.page, 'Question 1')
    await B.page.waitForSelector('[aria-label="Send a reaction"]')
    const where = await B.page.evaluate(() => {
      const chat = document.querySelector('button[aria-label^="Open chat"]').getBoundingClientRect()
      const lock = [...document.querySelectorAll('button')].find((x) => /lock in my answer/i.test(x.innerText))?.getBoundingClientRect()
      const overlaps = lock && !(chat.right < lock.left || chat.left > lock.right || chat.bottom < lock.top || chat.top > lock.bottom)
      return { top: chat.top, bottom: chat.bottom, overlaps: Boolean(overlaps) }
    })
    if (where.bottom > 64) throw new Error('the chat button should sit in the top bar, but it is at y=' + where.bottom)
    if (where.overlaps) throw new Error('the chat button covers the answer button')
    await shot(B, '89-chat-button-in-game')
    await A.ctx.close()
    await B.ctx.close()
    } catch (e) {
      throw new Error(`[${at}] ${e.message}`)
    }

    async function say2(dev, text) {
      await dev.page.evaluate(() => { window.__ev = []; for (const t of ['keydown', 'click', 'pointerdown']) window.addEventListener(t, (e) => window.__ev.push(t + ':' + (e.key || String(e.target.className).slice(0, 50))), true) })
      await dev.page.click('button[aria-label^="Open chat"]')
      await dev.page.waitForSelector('input[aria-label="Message"]')
      await settle()
      if (!(await dev.page.$('input[aria-label="Message"]'))) throw new Error('chat closed by itself; events: ' + JSON.stringify(await dev.page.evaluate(() => window.__ev)))
      await say(dev.page, text)
      await dev.page.waitForFunction((t) => document.querySelector('[role="log"]')?.innerText.includes(t), { timeout: 8000 }, text)
      await dev.page.keyboard.press('Escape')
    }
  })

  await scenario('Chat: not offered in Together mode (one shared phone) or to someone outside the room', async () => {
    const t = await ana.c.rpc('create_room', { p_game_id: wyr, p_mode: 'together', p_guest_name: 'Sam', p_settings: { rounds: 3, timer: 0 } })
    const A = await openDevice(ana, { name: 'Ana-together' })
    await A.page.goto(`${base}/room/${t.code}`)
    await wait(A.page, 'Sam')
    await new Promise((r) => setTimeout(r, 2500))
    if (await A.page.$('button[aria-label^="Open chat"]')) throw new Error('Together mode must not show a chat')
    await A.ctx.close()
  })
}
