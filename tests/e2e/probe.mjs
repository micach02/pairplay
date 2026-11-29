// One-off layout probe: node tests/e2e/probe.mjs <route> [--skip-build]   (phone width, logs elements wider than their container)
import { createKit, PORT } from './kit.mjs'
const route = process.argv[2] || '/calendar'
const kit = await createKit({ skipBuild: process.argv.includes('--skip-build') })
try {
  const a = await kit.backend.user('Ana')
  const b = await kit.backend.user('Ben')
  await a.c.rpc('create_couple', { p_name: 'A & B' })
  const inv = await a.c.rpc('create_invitation')
  await b.c.rpc('accept_invitation', { p_code: inv.code })
  await kit.backend.db.query(`update pairplay.couples set anniversary = (current_date - interval '4 months')::date`)
  const D = await kit.openDevice(a, { mobile: true, name: 'probe' })
  await D.page.goto(`http://127.0.0.1:${PORT}${route}`)
  await new Promise((r) => setTimeout(r, 2500))
  const out = await D.page.evaluate(() => {
    const res = []
    for (const el of document.querySelectorAll('main *')) {
      const p = el.parentElement
      if (!p) continue
      const r = el.getBoundingClientRect()
      const pr = p.getBoundingClientRect()
      if (r.width > 0 && r.right > pr.right + 1 && getComputedStyle(el).position !== 'absolute') res.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 5).join('.')} w=${Math.round(r.width)} right=${Math.round(r.right)} parentRight=${Math.round(pr.right)}`)
    }
    return res.slice(0, 12)
  })
  console.log(out.join('\n') || '(nothing wider than its parent)')
  await D.ctx.close()
} finally {
  await kit.finish().catch(() => {})
}
