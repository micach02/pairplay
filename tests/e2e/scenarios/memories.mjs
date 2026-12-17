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

  // ------------------------------------------------------------------------------------------------ redesigned page
  const coupleId = async () => (await backend.db.query(`select couple_id from pairplay.couple_members where user_id = $1 and left_at is null`, [tess.id])).rows[0].couple_id
  let seeded = false
  const seed = async () => {
    if (seeded) return
    seeded = true
    const cid = await coupleId()
    const alb = (await backend.db.query(`insert into pairplay.memory_albums (couple_id, created_by, name) values ($1, $2, 'Summer trip') returning id`, [cid, tess.id])).rows[0].id
    const rows = [
      // five in one month (the first becomes the big tile), some from the partner, plus one from January
      ...[1, 2, 3, 4, 5].map((d) => ['2025-06-0' + d, `June day ${d}`, d % 2 ? tess.id : uno.id, alb]),
      ['2025-01-15', 'Winter walk', tess.id, null],
    ]
    for (const [date, caption, by, album] of rows) {
      await backend.db.query(`insert into pairplay.memories (couple_id, uploaded_by, storage_path, caption, memory_date, album_id) values ($1, $2, $3, $4, $5::date, $6)`,
        [cid, by, `${cid}/${crypto.randomUUID()}.png`, caption, date, album])
    }
    // one from exactly a year ago, for "On this day"
    // ("today" is the visitor's local date, as on the page; the database's current_date is UTC, a different day for part of the night)
    const now = new Date()
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    await backend.db.query(`insert into pairplay.memories (couple_id, uploaded_by, storage_path, caption, memory_date) values ($1, $2, $3, 'A year ago today', ($4::date - interval '1 year')::date)`,
      [cid, tess.id, `${cid}/${crypto.randomUUID()}.png`, localToday])
  }
  const count = async () => (await backend.db.query(`select count(*)::int n from pairplay.memories`)).rows[0].n
  const dialogButton = (page, test) => page.evaluate((src) => {
    const re = new RegExp(src, 'i')
    const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => re.test(x.innerText.trim()))
    if (!b) throw new Error('no dialog button matching ' + src)
    b.click()
  }, test)

  await scenario('Memories page: hero with stats, album shelf, month sections and "On this day"', async () => {
    await seed()
    const n = await count()
    const T = await openDevice(tess, { name: 'Tess-page' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, `${n} photos`)                                                  // hero stat
    await wait(T.page, '2 albums')                                                  // 'Summer trip' + the one made in the typing test
    await wait(T.page, 'On this day')
    await wait(T.page, 'A memory from 1 year ago')
    await wait(T.page, 'June 2025')                                                    // month sections
    await wait(T.page, 'January 2025')
    await wait(T.page, 'Summer trip')                                                  // album card
    const big = await T.page.evaluate(() => {
      const sec = document.querySelector('section[aria-label="June 2025"]')
      const tiles = [...sec.querySelectorAll('li')]
      return tiles.length >= 5 && tiles[0].getBoundingClientRect().width > tiles[1].getBoundingClientRect().width * 1.5
    })
    if (!big) throw new Error('the first photo of a busy month should be a larger tile')
    await shot(T, '67-memories-redesign-desktop')
    if (!(await T.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))) throw new Error('memories page scrolls horizontally on desktop')
    await T.page.evaluate(() => document.querySelector('section[aria-label="June 2025"]').scrollIntoView({ block: 'start' }))
    await shot(T, '72-memories-mosaic')
    await T.ctx.close()
  })

  await scenario('Memories page on a phone: no sideways scrolling and a two-column grid', async () => {
    const T = await openDevice(tess, { mobile: true, name: 'Tess-page-mobile' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'On this day')
    if (!(await T.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))) throw new Error('memories page scrolls horizontally on a phone')
    const cols = await T.page.evaluate(() => {
      const li = [...document.querySelectorAll('section[aria-label="June 2025"] li')]
      return new Set(li.map((x) => Math.round(x.getBoundingClientRect().left))).size
    })
    if (cols !== 2) throw new Error('expected a 2-column grid on a phone, got ' + cols)
    await shot(T, '68-memories-redesign-mobile')
    await T.ctx.close()
  })

  await scenario('Viewer: open a photo, move with arrow keys, edit the caption, favorite, delete only your own', async () => {
    const T = await openDevice(tess, { name: 'Tess-viewer' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'June 2025')
    const n = await count()
    // "June day 4" was added by the partner: it opens, but offers no Delete
    await T.page.evaluate(() => document.querySelector('button[aria-label="Open memory June day 4"]').click())
    await wait(T.page, `/ ${n}`)
    await wait(T.page, 'Added by Uno')
    if (await T.page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].some((b) => /^delete$/i.test(b.innerText.trim())))) throw new Error('a photo your partner added must not show Delete')
    await shot(T, '69-viewer')

    const counter = () => T.page.evaluate(() => document.querySelector('[role=dialog] p[aria-live]')?.innerText.trim())
    const first = await counter()
    await T.page.keyboard.press('ArrowRight')
    await T.page.waitForFunction((b) => document.querySelector('[role=dialog] p[aria-live]')?.innerText.trim() !== b, { timeout: 5000 }, first)
    await T.page.keyboard.press('ArrowLeft')
    await T.page.waitForFunction((b) => document.querySelector('[role=dialog] p[aria-live]')?.innerText.trim() === b, { timeout: 5000 }, first)

    // edit the caption
    await dialogButton(T.page, '^edit$')
    await T.page.waitForSelector('[role=dialog] textarea')
    await T.page.$eval('[role=dialog] textarea', (el) => { el.focus(); el.select() })                 // replace the old caption
    await T.page.keyboard.type('Best day of the trip')
    await dialogButton(T.page, '^save changes$')
    await wait(T.page, 'Best day of the trip')
    if ((await backend.db.query(`select 1 from pairplay.memories where caption = 'Best day of the trip'`)).rows.length !== 1) throw new Error('the edited caption was not saved: ' + JSON.stringify((await backend.db.query(`select caption from pairplay.memories order by caption`)).rows.map((r) => r.caption)) + ' | ' + JSON.stringify(backend.log.errors.slice(-3)))

    // favorite it
    await dialogButton(T.page, '^favorite$')
    await T.page.waitForFunction(() => [...document.querySelectorAll('[role=dialog] button')].some((b) => /favorited/i.test(b.innerText)), { timeout: 5000 })
    if (!(await backend.db.query(`select 1 from pairplay.memories where caption = 'Best day of the trip' and is_favorite`)).rows.length) throw new Error('favorite was not saved')

    // Escape closes the viewer
    await T.page.keyboard.press('Escape')
    await T.page.waitForFunction(() => !document.querySelector('[role=dialog]'), { timeout: 5000 })

    // delete one of my own from the viewer
    const before = await count()
    await T.page.evaluate(() => document.querySelector('button[aria-label="Open memory Winter walk"]').click())
    await wait(T.page, 'Added by you')
    await dialogButton(T.page, '^delete$')
    await wait(T.page, 'Delete this memory?')
    await dialogButton(T.page, 'delete forever')
    await T.page.waitForFunction(() => !document.querySelector('button[aria-label="Open memory Winter walk"]'), { timeout: 8000 })
    if ((await count()) !== before - 1) throw new Error('the memory was not deleted')
    await T.ctx.close()
  })

  await scenario('Select mode: move photos to an album and favorite; rename and delete an album (photos stay)', async () => {
    const T = await openDevice(tess, { name: 'Tess-select' })
    await T.page.goto(`${base}/memories`)
    await wait(T.page, 'June 2025')
    const press = (label) => T.page.evaluate((l) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === l)?.click(), label)

    await press('Select')
    await T.page.evaluate(() => {
      document.querySelector('button[aria-label^="Select A year ago today"]').click()
      document.querySelector('button[aria-label^="Select June day 1"]').click()
    })
    await wait(T.page, '2 selected')
    await shot(T, '70-select-mode')
    const albumId = (await backend.db.query(`select id from pairplay.memory_albums where name = 'Summer trip'`)).rows[0].id
    await T.page.select('#bulk-move', albumId)
    await T.page.waitForFunction(() => !document.body.innerText.includes('2 selected'), { timeout: 8000 })
    const moved = (await backend.db.query(`select count(*)::int n from pairplay.memories where caption = 'A year ago today' and album_id = $1`, [albumId])).rows[0].n
    if (moved !== 1) throw new Error('the photo was not moved into the album')

    // open the album: my own album offers rename / delete
    await T.page.evaluate(() => [...document.querySelectorAll('[role=group] button')].find((b) => /Summer trip/.test(b.innerText)).click())
    await wait(T.page, 'Your album')
    await T.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Rename/.test(b.innerText)).click())
    await wait(T.page, 'Rename album')
    await T.page.waitForSelector('input[placeholder="Summer 2025"]')
    await T.page.$eval('input[placeholder="Summer 2025"]', (el) => { el.focus(); el.select() })
    await T.page.keyboard.type('Beach week')
    await T.page.keyboard.press('Enter')
    await wait(T.page, 'Beach week')
    if (!(await backend.db.query(`select 1 from pairplay.memory_albums where name = 'Beach week'`)).rows.length) throw new Error('album was not renamed: ' + JSON.stringify((await backend.db.query(`select name from pairplay.memory_albums`)).rows) + ' | ' + JSON.stringify(backend.log.errors.slice(-3)))

    const photos = await count()
    await T.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Delete album/.test(b.innerText)).click())
    await wait(T.page, 'Only the album is removed')
    await dialogButton(T.page, '^delete album$')
    await T.page.waitForFunction(() => !document.body.innerText.includes('Beach week'), { timeout: 8000 })
    if ((await count()) !== photos) throw new Error('deleting an album must keep its photos')
    if ((await backend.db.query(`select count(*)::int n from pairplay.memories where album_id is not null`)).rows[0].n !== 0) throw new Error('photos still point at the deleted album')
    await shot(T, '71-after-album-delete')
    await T.ctx.close()
  })
}
