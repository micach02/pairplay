// Love notes: photos, replies, search, ideas and the "new" marker. Two real browsers, real UI, real SQL.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// a valid 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

export default async function notesScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const db = backend.db
  const nia = await backend.user('Nia')
  const oli = await backend.user('Oli')
  await nia.c.rpc('create_couple', { p_name: 'Nia & Oli' })
  const inv = await nia.c.rpc('create_invitation')
  await oli.c.rpc('accept_invitation', { p_code: inv.code })
  const cid = (await db.query(`select couple_id from pairplay.couple_members where user_id = $1`, [nia.id])).rows[0].couple_id

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairplay-notes-'))
  const photo = (name) => {
    const f = path.join(dir, name)
    fs.writeFileSync(f, PNG)
    return f
  }
  const textFile = path.join(dir, 'notes.txt')
  fs.writeFileSync(textFile, 'not an image')

  const log = async (page) => {
    await page.waitForSelector('[aria-label="Messages"]', { timeout: 8000 })
    return page.$eval('[aria-label="Messages"]', (el) => el.innerText)
  }
  const inLog = (page, text, timeout = 15000) => page.waitForFunction((t) => document.querySelector('[aria-label="Messages"]')?.innerText.includes(t), { timeout }, text)
  /** click a button (by aria-label) inside the note whose text contains `text` */
  const noteAction = (page, text, label) => page.evaluate((t, l) => {
    const note = [...document.querySelectorAll('div[id^="note-"]')].find((n) => n.innerText.includes(t))
    if (!note) throw new Error('no note containing: ' + t)
    const btn = note.querySelector(`button[aria-label="${l}"]`)
    if (!btn) throw new Error('no ' + l + ' button in that note')
    btn.click()
  }, text, label)
  const send = async (page) => page.click('button[aria-label="Send note"]')
  /** the filter tabs (the sidebar has its own "Favorites" link, so match by role) */
  const tab = (page, name) => page.evaluate((n) => [...document.querySelectorAll('[role="tab"]')].find((t) => new RegExp('^' + n, 'i').test(t.innerText.trim())).click(), name)
  const photoLoaded = (page) => page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Messages"] img')].some((i) => i.complete && i.naturalWidth > 0), { timeout: 15000 })

  await scenario('Photo notes: send with a caption and alone; the partner sees, opens and walks through them', async () => {
    const N = await openDevice(nia, { name: 'Nia-photo' })
    const O = await openDevice(oli, { mobile: true, name: 'Oli-photo' })
    await N.page.goto(`${base}/notes`)
    await wait(N.page, 'No notes yet')

    // a text file is refused with a clear message, nothing is attached
    await (await N.page.$('#note-photo')).uploadFile(textFile)
    await wait(N.page, 'Please choose a JPG, PNG, WebP or GIF image')
    if (await N.page.$('img[alt="The photo you are about to send"]')) throw new Error('a non-image was attached')

    // a photo with a caption
    await (await N.page.$('#note-photo')).uploadFile(photo('view.png'))
    await N.page.waitForSelector('img[alt="The photo you are about to send"]')
    await wait(N.page, 'view.png')
    await shot(N, '96-notes-photo-preview')
    await N.page.type('#note-text', 'Look at this view')
    await send(N.page)
    await inLog(N.page, 'Look at this view')
    await photoLoaded(N.page)
    if (await N.page.$('img[alt="The photo you are about to send"]')) throw new Error('the preview stayed after sending')

    // a photo with no text at all
    await (await N.page.$('#note-photo')).uploadFile(photo('plain.png'))
    await N.page.waitForSelector('img[alt="The photo you are about to send"]')
    await send(N.page)
    await N.page.waitForFunction(() => document.querySelectorAll('[aria-label="Messages"] img').length >= 2, { timeout: 15000 })

    // the database holds both, and the partner was told about the photo
    const rows = (await db.query(`select body, image_path from pairplay.love_notes where couple_id = $1 order by created_at`, [cid])).rows
    if (rows.length !== 2 || !rows.every((r) => r.image_path?.startsWith(`${cid}/notes/`))) throw new Error('unexpected rows: ' + JSON.stringify(rows))
    const titles = (await db.query(`select title from pairplay.notifications where user_id = $1`, [oli.id])).rows.map((r) => r.title)
    if (!titles.some((t) => /New (love note|photo) from Nia/.test(t))) throw new Error('the partner was not notified: ' + titles.join(' | '))     // (the photo-only title is covered by the DB tests)

    // Oli, on a phone, sees them and opens one in the viewer
    await O.page.goto(`${base}/notes`)
    await inLog(O.page, 'Look at this view')
    await photoLoaded(O.page)
    await O.page.click('button[aria-label="Open photo"]')
    await O.page.waitForSelector('[role="dialog"][aria-label="Photo from a love note"]')
    await wait(O.page, 'Nia')
    await wait(O.page, 'Look at this view')
    await wait(O.page, '1 of 2')
    await shot(O, '97-notes-photo-viewer-mobile')
    await O.page.keyboard.press('ArrowRight')
    await wait(O.page, '2 of 2')
    await O.page.keyboard.press('ArrowLeft')
    await wait(O.page, '1 of 2')
    await O.page.keyboard.press('Escape')
    await O.page.waitForSelector('[role="dialog"][aria-label="Photo from a love note"]', { hidden: true })

    // the Photos tab is a gallery of just the pictures
    await tab(O.page, 'Photos')
    await O.page.waitForSelector('ul[aria-label="Photos"] button[aria-label^="Open photo from"]')
    const n = await O.page.$$eval('ul[aria-label="Photos"] li', (l) => l.length)
    if (n !== 2) throw new Error('expected 2 photos in the gallery, got ' + n)
    const sideways = await O.page.evaluate(() => document.documentElement.scrollWidth > 391)
    if (sideways) throw new Error('photo gallery scrolls sideways on a phone')
    await shot(O, '98-notes-photos-tab-mobile')
    await O.page.click('ul[aria-label="Photos"] button[aria-label^="Open photo from"]')
    await O.page.waitForSelector('[role="dialog"][aria-label="Photo from a love note"]')
    await O.page.keyboard.press('Escape')
    await N.ctx.close()
    await O.ctx.close()
  })

  await scenario('Photo notes: deleting a photo note removes the note and its file; only the sender can', async () => {
    const N = await openDevice(nia, { name: 'Nia-del' })
    const O = await openDevice(oli, { name: 'Oli-del' })
    await N.page.goto(`${base}/notes`)
    await O.page.goto(`${base}/notes`)
    await inLog(N.page, 'Look at this view')
    await inLog(O.page, 'Look at this view')
    // Oli has no delete button on Nia's photo note
    const oliCan = await O.page.evaluate(() => [...document.querySelectorAll('div[id^="note-"]')].find((n) => n.innerText.includes('Look at this view')).querySelector('button[aria-label="Delete note"]') !== null)
    if (oliCan) throw new Error("the partner is offered a delete button on someone else's note")

    const filesBefore = (await db.query(`select count(*)::int n from storage.objects where name like $1`, [`${cid}/notes/%`])).rows[0].n
    await noteAction(N.page, 'Look at this view', 'Delete note')
    await wait(N.page, 'Delete this photo note?')
    await click(N.page, 'Delete', { exact: true })
    await N.page.waitForFunction(() => !document.querySelector('[aria-label="Messages"]').innerText.includes('Look at this view'), { timeout: 10000 })
    await new Promise((r) => setTimeout(r, 800))
    const left = (await db.query(`select count(*)::int n from pairplay.love_notes where couple_id = $1`, [cid])).rows[0].n
    const filesAfter = (await db.query(`select count(*)::int n from storage.objects where name like $1`, [`${cid}/notes/%`])).rows[0].n
    if (left !== 1) throw new Error('expected 1 note left, got ' + left)
    if (filesAfter !== filesBefore - 1) throw new Error(`the photo file was not removed (${filesBefore} -> ${filesAfter})`)
    await N.ctx.close()
    await O.ctx.close()
  })

  await scenario('Replies, search, favorites tab and note ideas', async () => {
    await nia.c.rpc('send_love_note', { p_body: 'Dinner tonight? Maybe sinigang?' })
    const N = await openDevice(nia, { name: 'Nia-reply' })
    const O = await openDevice(oli, { name: 'Oli-reply' })
    await N.page.goto(`${base}/notes`)
    await O.page.goto(`${base}/notes`)
    await inLog(O.page, 'Dinner tonight')

    // Oli replies to that note
    await noteAction(O.page, 'Dinner tonight', 'Reply')
    await wait(O.page, 'Replying to Nia')
    await O.page.type('#note-text', 'Yes please, with extra calamansi')
    await send(O.page)
    await inLog(O.page, 'extra calamansi')
    await O.page.waitForSelector('button[aria-label^="Replying to Nia: Dinner tonight"]')
    if (await O.page.$('[role="status"] button[aria-label="Cancel reply"]')) throw new Error('the reply banner stayed after sending')
    await shot(O, '99-notes-reply')
    const stored = (await db.query(`select reply_to is not null as r from pairplay.love_notes where body like 'Yes please%'`)).rows[0]
    if (!stored?.r) throw new Error('reply_to was not stored')

    // Nia sees the quote
    await N.page.reload()
    await N.page.waitForSelector('button[aria-label^="Replying to You: Dinner tonight"]', { timeout: 15000 })      // her own note, so it reads "You"

    // cancelling a reply works
    await noteAction(N.page, 'extra calamansi', 'Reply')
    await wait(N.page, 'Replying to Oli')
    await N.page.click('button[aria-label="Cancel reply"]')
    await N.page.waitForFunction(() => !document.body.innerText.includes('Replying to Oli'))

    // search
    await N.page.click('button[aria-label="Search notes"]')
    await N.page.type('input[aria-label="Search notes"]', 'calamansi')
    await wait(N.page, '1 note match')
    const shown = await log(N.page)
    if (shown.includes('Dinner tonight?') && !shown.includes('extra calamansi')) throw new Error('search showed the wrong note')
    await N.page.click('button[aria-label="Clear search"]')
    await inLog(N.page, 'Dinner tonight')

    // favorites tab
    await noteAction(N.page, 'extra calamansi', 'Add to favorites')
    await N.page.waitForFunction(() => [...document.querySelectorAll('[role="tab"]')].some((t) => /^favorites\s*1/i.test(t.innerText.trim())), { timeout: 8000 })
    await tab(N.page, 'Favorites')
    await N.page.waitForFunction(() => document.querySelectorAll('[aria-label="Messages"] div[id^="note-"]').length === 1, { timeout: 8000 }).catch(() => { throw new Error('the favorites tab shows notes that are not favorites') })      // (the favorite quotes the other note, so count notes, not words)
    await inLog(N.page, 'extra calamansi')
    await tab(N.page, 'All')
    await inLog(N.page, 'Dinner tonight')

    // note ideas fill the box without sending
    await N.page.click('button[aria-label="Note ideas"]')
    await wait(N.page, 'Surprise me')
    await click(N.page, 'Missing you')
    await click(N.page, 'I miss your laugh.')
    const v1 = await N.page.$eval('#note-text', (e) => e.value)
    if (v1 !== 'I miss your laugh.') throw new Error('idea not placed in the box: ' + v1)
    await N.page.click('button[aria-label="Note ideas"]')
    await wait(N.page, 'Surprise me')
    await click(N.page, 'Surprise me')
    const v2 = await N.page.$eval('#note-text', (e) => e.value)
    if (!v2 || v2 === v1) throw new Error('"Surprise me" did not pick a different idea')
    await shot(N, '100-notes-ideas')
    await N.ctx.close()
    await O.ctx.close()
  })

  await scenario('Notes that arrived while you were away are marked "New"', async () => {
    await nia.c.rpc('send_love_note', { p_body: 'While you were out #1' })
    await nia.c.rpc('send_love_note', { p_body: 'While you were out #2' })
    const O = await openDevice(oli, { name: 'Oli-new' })
    await O.page.goto(`${base}/notes`)
    await inLog(O.page, 'While you were out #2')
    await O.page.waitForFunction(() => document.querySelector('[aria-label="Messages"]').innerText.includes('NEW'), { timeout: 8000 })
    await O.ctx.close()
  })

  await scenario('Notes page on a phone: no sideways scrolling with photos, replies and the ideas panel open', async () => {
    const M = await openDevice(oli, { mobile: true, name: 'Oli-notes-m' })
    await M.page.goto(`${base}/notes`)
    await inLog(M.page, 'extra calamansi')
    await M.page.click('button[aria-label="Note ideas"]')
    await wait(M.page, 'Surprise me')
    await new Promise((r) => setTimeout(r, 600))
    if (await M.page.evaluate(() => document.documentElement.scrollWidth > 391)) throw new Error('notes page scrolls sideways on a phone')
    await shot(M, '101-notes-mobile')
    await M.ctx.close()
  })
}
