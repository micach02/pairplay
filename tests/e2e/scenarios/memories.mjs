// Memories on a phone: typing in dialogs must keep the keyboard open, and several photos upload in one go.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// a valid 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

export default async function memoryScenarios({ backend, PORT, openDevice, wait, click, shot, scenario }) {
  const base = `http://127.0.0.1:${PORT}`
  const tess = await backend.user('Tess')
  const uno = await backend.user('Uno')
  await tess.c.rpc('create_couple', { p_name: 'Tess & Uno' })
  const inv = await tess.c.rpc('create_invitation')
  await uno.c.rpc('accept_invitation', { p_code: inv.code })

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairplay-photos-'))
  const photo = (name) => {
    const f = path.join(dir, name)
    fs.writeFileSync(f, PNG)
    return f
  }
  const files = ['beach.png', 'sunset.png', 'dinner.png'].map(photo)
  const notAPhoto = path.join(dir, 'notes.txt')
  fs.writeFileSync(notAPhoto, 'not an image')

  await scenario('Phone: typing an album name keeps the keyboard open (focus stays in the field for every letter)', async () => {
    const T = await openDevice(tess, { mobile: true, name: 'Tess-mobile' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'Our memories')
    await click(T.page, 'New album')
    await wait(T.page, 'Album name')
    await T.page.waitForSelector('input[placeholder="Summer 2025"]')
    await new Promise((r) => setTimeout(r, 400))                                   // let the dialog finish opening

    const text = 'Summer trip with you'
    // Any blur of the field would dismiss the on-screen keyboard on a phone, even if focus comes back a moment later.
    await T.page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Summer 2025"]')
      window.__blurs = 0
      el.addEventListener('blur', () => { window.__blurs += 1 })
      el.focus()
    })
    for (const ch of text) {
      await T.page.keyboard.type(ch)
      await new Promise((r) => setTimeout(r, 90))                                  // longer than the dialog's focus timer
    }
    const blurs = await T.page.evaluate(() => window.__blurs)
    if (blurs) throw new Error(`the field lost focus ${blurs} time(s) while typing (the mobile keyboard would close)`)
    const value = await T.page.$eval('input[placeholder="Summer 2025"]', (el) => el.value)
    if (value !== text) throw new Error(`typed "${text}" but the field holds "${value}"`)
    await shot(T, '64-album-typing-mobile')

    await T.page.keyboard.press('Enter')                                           // Enter creates it
    await wait(T.page, text)
    await T.ctx.close()
  })

  await scenario('Phone: the challenge-note box also keeps focus while typing (same dialog fix)', async () => {
    const T = await openDevice(tess, { mobile: true, name: 'Tess-notes' })
    await T.page.goto(`${base}/challenges`)
    await wait(T.page, "Today's daily")                                                 // wait for the challenges to load
    await T.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /mark complete/i.test(b.innerText) && !b.disabled).click())   // DOM click: the fixed bottom nav can cover the card on a phone
    await wait(T.page, 'Mark as complete')
    await T.page.waitForSelector('[role=dialog] textarea')
    await new Promise((r) => setTimeout(r, 400))
    await T.page.evaluate(() => {
      const el = document.querySelector('[role=dialog] textarea')
      window.__blurs = 0
      el.addEventListener('blur', () => { window.__blurs += 1 })
    })
    await T.page.tap('[role=dialog] textarea')                                       // the user taps the box
    for (const ch of 'we did it together') {
      await T.page.keyboard.type(ch)
      await new Promise((r) => setTimeout(r, 90))
    }
    const blurs = await T.page.evaluate(() => window.__blurs)
    if (blurs) throw new Error(`the note box lost focus ${blurs} time(s) while typing`)
    await T.ctx.close()
  })

  await scenario('Several photos upload at once: thumbnails, skipping non-photos, removing one, shared caption, all saved', async () => {
    const T = await openDevice(tess, { name: 'Tess-upload' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'No memories here yet')
    await click(T.page, 'Add memories')
    await wait(T.page, 'Tap to choose photos')
    const input = await T.page.$('#memory-file')
    if (!(await input.evaluate((el) => el.multiple))) throw new Error('the file input does not allow multiple files')

    await input.uploadFile(...files, notAPhoto)                                    // three photos and one text file
    await wait(T.page, '3 of 20 photos')
    await wait(T.page, 'notes.txt')                                                // the text file was refused, with a reason
    await shot(T, '65-upload-multi-selected')

    // remove one, then add it back: the list follows
    await T.page.evaluate(() => document.querySelector('button[aria-label="Remove sunset.png"]').click())
    await wait(T.page, '2 of 20 photos')
    await (await T.page.$('#memory-file')).uploadFile(files[1], files[1])          // the same photo twice only counts once
    await wait(T.page, '3 of 20 photos')

    await T.page.type('textarea', 'Our weekend away')
    await wait(T.page, 'Caption (used for every photo)')
    await click(T.page, 'Save 3 memories')
    await wait(T.page, '3 memories saved')

    // saved: stored files, DB rows with the shared caption, and the grid shows all three
    const rows = (await backend.db.query(`select caption, album_id from pairplay.memories`)).rows
    if (rows.length !== 3 || !rows.every((r) => r.caption === 'Our weekend away')) throw new Error('expected 3 memories with the shared caption, got ' + JSON.stringify(rows))
    if (backend.log.uploads.length !== 3 || new Set(backend.log.uploads).size !== 3) throw new Error('expected 3 distinct uploaded files: ' + backend.log.uploads.join(', '))
    await T.page.waitForFunction(() => document.querySelectorAll('img[alt="Our weekend away"]').length === 3, { timeout: 15000 })
    await shot(T, '66-upload-multi-done')

    // the partner can see all three
    const partnerRows = await uno.c.q(`select id from pairplay.memories`)
    if (partnerRows.length !== 3) throw new Error('partner sees ' + partnerRows.length + ' memories')
    await T.ctx.close()
  })

  await scenario('A single photo still works the old way', async () => {
    const T = await openDevice(tess, { name: 'Tess-single' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'Our memories')
    await click(T.page, 'Add memories')
    await wait(T.page, 'Tap to choose photos')
    await (await T.page.$('#memory-file')).uploadFile(photo('single.png'))
    await wait(T.page, '1 of 20 photos')
    await click(T.page, 'Save memory')
    await wait(T.page, 'Memory saved')
    const n = (await backend.db.query(`select count(*)::int n from pairplay.memories`)).rows[0].n
    if (n !== 4) throw new Error('expected 4 memories in total, got ' + n)
    await T.ctx.close()
  })
}
