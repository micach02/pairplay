// E2E support: serves the built app and answers Supabase HTTP calls from the REAL
// SQL engine (PGlite running the actual migrations + seed). Nothing about game logic
// is faked: RPCs execute the production functions under the caller's identity, with RLS.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createDb, createUser, client } from '../db/harness.js'

export const API = 'http://127.0.0.1:54321'
export const ANON = 'e2e-anon-key-0000000000000000'

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
export function fakeJwt(uid, email) {
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`
}
const uidFromAuth = (h) => {
  try {
    return JSON.parse(Buffer.from(String(h).replace(/^Bearer /, '').split('.')[1], 'base64url').toString()).sub
  } catch {
    return null
  }
}

export function sessionFor(uid, email, name) {
  const access = fakeJwt(uid, email)
  return {
    access_token: access,
    refresh_token: 'e2e-refresh',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: { display_name: name }, identities: [{ provider: 'email' }] },
  }
}

// a small gradient PNG served for every signed image URL
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAAC2ElEQVR42u3QZVoUUBQG4Lsq7Aa7xe7uXI4oiKIoio6i091jd2N31wI898ydf5xvBd/zvCt43b9D0b8HvT/iQPS3+rXf+yn2xX6o73u9b017Yl/Vl91x8Vnsin9SH3d6H8SOxPuWd9u9t2Jb4o16vTUpXoktyZfqxWZv2EsNb0o9V882ek/FhtQT9Xh9WjwS69IPWx6s9e6LNZl76u5q745Ylbmtbq3MiptNK7I31PXl3jWxLHdVNZZ6ddGZqynHHbBT68w77oCd6pK84w7Y0SDu2DsVCeIO2Kks1iDuWDtlCeIO2AlB3LF2SovyjjtgR4O4Y+8UJYg7YKe4sOC4A3YKEsQdsBOCuGPt5BcUHHfATiuIO8ZOzgdxx97xQdwBO7n5GsQdaycrQdwBOyGIO9ZOZl7RcQfsaBB37J20BHEH7KTnahB3rJ2UBHEH7IQg7lg7yTlFxx2wo0HcsXcSEsQdsJOYXXLcATvxZhB3rB0fxB2wE4K4Y+3EZpUcd8COBnHH3olKEHfATnSmBnHH2rkiQdwBOyGIO9bO5Rllxx2wo0HcsXeGJIg7YGdougZxx9q5JEHcATshiDvWzsWOsuMO2GkGccfcifgg7tg7kY6K4w7YibRrEHesnQsSxB2wE4K4Y+2cn1Zx3AE7GsQde2dQgrgDdganahB3rJ1zEsQdsBOCuGPtnJ1SddwBOxrEHXtnQIK4A3YGJreCuDPizplmEHesHR/EHbATgrhj7ZyeVHXcATsaxB17p1+CuAN2+ifWHHfAzikJ4g7YCUHcsXZOTqg57oAdDeKOvdMnQdwBO33jNYg71s4JCeIO2AlB3LF2jo+rO+6AnVYQd4ydXh/EHXvHB3EH7PSO1SDuWDvHJIg7YCcEccfa6RlTd9wBOxrEHXunW4K4A3a6Rzccd8DOUQniDtgJQdyxdo6MajjugB0N4o690yVB3AE7XW0hiDsj7xxua/wHDqe0T11u2kkAAAAASUVORK5CYII=', 'base64')

export async function startBackend() {
  const db = await createDb()
  const users = {}
  async function user(name) {
    const email = `${name.toLowerCase()}@example.com`
    const id = await createUser(db, name, email)
    users[id] = { id, email, name }
    return { id, email, name, c: client(db, id), session: sessionFor(id, email, name) }
  }
  const log = { rpc: [], errors: [], uploads: [] }
  const files = new Map()

  /** Handle a request that the browser sent to the fake Supabase origin. */
  async function handle(req) {
    const url = new URL(req.url())
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*' }
    if (req.method() === 'OPTIONS') return { status: 204, headers: cors, body: '' }
    const json = (status, body) => ({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: status === 204 ? '' : JSON.stringify(body) })
    const uid = uidFromAuth(req.headers()['authorization'])
    const u = users[uid]

    if (url.pathname.startsWith('/auth/v1/user')) return json(200, u ? sessionFor(u.id, u.email, u.name).user : {})
    if (url.pathname.startsWith('/auth/v1/')) return json(200, {})

    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)
    if (rpc && u) {
      const args = req.postData() ? JSON.parse(req.postData()) : {}
      log.rpc.push({ uid: u.name, fn: rpc[1] })
      try {
        const c = client(db, uid)
        const r = await c.rpc(rpc[1], args)
        return json(200, r === '' || r === undefined ? null : r)
      } catch (e) {
        log.errors.push({ uid: u.name, fn: rpc[1], message: e.message })
        return json(400, { code: 'P0001', message: e.message, details: null, hint: null })
      }
    }

    // --- Storage (private memories bucket): files are kept in memory, signed URLs point back at this fake ---
    const bucketPath = url.pathname.match(/^\/storage\/v1\/object\/(sign\/)?pairplay-memories(?:\/(.+))?$/)
    if (bucketPath && (u || req.method() === 'GET')) {                                   // signed image URLs are fetched by <img>, with no auth header
      const [, signed, file] = bucketPath
      if (req.method() === 'POST' && signed && !file) {                                   // createSignedUrls
        const { paths = [] } = JSON.parse(req.postData() || '{}')
        return json(200, paths.map((path) => ({ error: null, path, signedURL: `/object/sign/pairplay-memories/${path}?token=fake` })))
      }
      if (req.method() === 'POST' && file) {                                              // upload
        files.set(decodeURIComponent(file), true)
        log.uploads.push(decodeURIComponent(file))
        await db.query(`insert into storage.objects (bucket_id, name, owner) values ('pairplay-memories', $1, $2)`, [decodeURIComponent(file), uid])    // what real storage records
        return json(200, { Key: `pairplay-memories/${file}`, Id: file })
      }
      if (req.method() === 'GET' && signed && file) return { status: 200, headers: { ...cors, 'Content-Type': 'image/png' }, body: TINY_PNG }
      if (req.method() === 'DELETE') {
        const { prefixes = [] } = JSON.parse(req.postData() || '{}')
        if (prefixes.length) await db.query(`delete from storage.objects where bucket_id = 'pairplay-memories' and name = any($1::text[])`, [prefixes])
        return json(200, [])
      }
    }

    const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/)
    if (table && u && (table[1] === 'memories' || table[1] === 'memory_albums')) {
      const c = client(db, uid)
      const single = /pgrst\.object/.test(req.headers()['accept'] || '')
      const coupleId = (url.searchParams.get('couple_id') || '').replace(/^eq\./, '')
      try {
        if (req.method() === 'GET') {
          const rows = table[1] === 'memories'
            ? await c.q(`select id, uploaded_by, album_id, storage_path, caption, to_char(memory_date, 'YYYY-MM-DD') as memory_date, is_favorite, created_at from pairplay.memories where couple_id = $1 order by memory_date desc, created_at desc`, [coupleId])
            : await c.q(`select id, name, created_by from pairplay.memory_albums where couple_id = $1 order by name`, [coupleId])
          return json(200, rows)
        }
        const idEq = (url.searchParams.get('id') || '').replace(/^eq\./, '')
        if (req.method() === 'PATCH' && idEq) {                                           // update (RLS + column grants apply)
          const body = JSON.parse(req.postData() || '{}')
          const allowed = table[1] === 'memories' ? ['caption', 'memory_date', 'album_id', 'is_favorite'] : ['name']
          const keys = Object.keys(body).filter((k) => allowed.includes(k))
          const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ')
          const returning = table[1] === 'memories' ? 'id' : 'id, name, created_by'
          const rows = await c.q(`update pairplay.${table[1]} set ${sets} where id = $1 returning ${returning}`, [idEq, ...keys.map((k) => body[k])])
          if (!rows.length) return json(400, { code: '42501', message: 'row-level security: nothing updated', details: null, hint: null })
          return json(200, single ? rows[0] : rows)
        }
        if (req.method() === 'DELETE' && idEq) {
          await c.q(`delete from pairplay.${table[1]} where id = $1`, [idEq])
          return json(204, null)
        }
        if (req.method() === 'POST') {
          const b = JSON.parse(req.postData() || '{}')
          const rows = table[1] === 'memories'
            ? await c.q(`insert into pairplay.memories (couple_id, uploaded_by, storage_path, caption, memory_date, album_id) values ($1, $2, $3, $4, $5, $6) returning id`,
                [b.couple_id, b.uploaded_by, b.storage_path, b.caption, b.memory_date, b.album_id])
            : await c.q(`insert into pairplay.memory_albums (couple_id, created_by, name) values ($1, $2, $3) returning id, name`, [b.couple_id, b.created_by, b.name])
          return json(201, single ? rows[0] : rows)
        }
      } catch (e) {
        log.errors.push({ uid: u.name, fn: table[1], message: e.message })
        return json(400, { code: 'P0001', message: e.message, details: null, hint: null })
      }
    }
    if (table && u) {
      const single = /pgrst\.object/.test(req.headers()['accept'] || '')
      const c = client(db, uid)
      if (table[1] === 'profiles' && req.method() === 'PATCH') {                          // the user edits their own profile (RLS + column grants apply)
        const body = JSON.parse(req.postData() || '{}')
        const keys = Object.keys(body).filter((k) => ['display_name', 'preferred_name', 'avatar_url', 'bio', 'birthday', 'love_language', 'status_emoji', 'status_text', 'cover', 'facts'].includes(k))
        const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ')
        const rows = (await c.q(`with u as (update pairplay.profiles set ${sets} where id = auth.uid() returning *) select to_jsonb(u) as r from u`, keys.map((k) => (k === 'facts' ? JSON.stringify(body[k]) : body[k])))).map((x) => x.r)
        return json(200, single ? rows[0] : rows)
      }
      if (table[1] === 'love_notes' && req.method() === 'DELETE') {                       // the sender deletes their note (RLS applies)
        await c.q(`delete from pairplay.love_notes where id = $1`, [(url.searchParams.get('id') || '').replace('eq.', '')])
        return { status: 204, headers: { ...cors }, body: '' }
      }
      if (table[1] === 'couples' && req.method() === 'PATCH') {                           // either partner edits the space (RLS + column grants apply)
        const body = JSON.parse(req.postData() || '{}')
        const keys = Object.keys(body).filter((k) => ['name', 'anniversary', 'motto', 'cover'].includes(k))
        const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ')
        const rows = (await c.q(`with u as (update pairplay.couples set ${sets} where id = $1 returning *) select to_jsonb(u) as r from u`, [url.searchParams.get('id')?.replace('eq.', ''), ...keys.map((k) => body[k])])).map((x) => x.r)
        return json(200, single ? rows[0] : rows)
      }
      if (table[1] === 'profiles') {
        const rows = (await c.q(`select to_jsonb(p) as r from pairplay.profiles p where id = auth.uid()`)).map((x) => x.r)
        return json(200, single ? rows[0] : rows)
      }
      if (table[1] === 'user_settings') {
        const rows = await c.q(`select * from pairplay.user_settings where user_id = auth.uid()`)
        return json(200, single ? rows[0] : rows)
      }

      // --- a handful of PostgREST reads the app performs, answered by real SQL (RLS applies) ---
      const eq = (name) => {
        const v = url.searchParams.get(name)
        return v && v.startsWith('eq.') ? v.slice(3) : null
      }
      const sel = url.searchParams.get('select') || ''
      let rows = null
      if (req.method() === 'GET') {
        if (table[1] === 'games') {
          const slug = eq('slug')
          rows = (await c.q(
            `select to_jsonb(g) || jsonb_build_object('game_categories', (select jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'icon', x.icon) from pairplay.game_categories x where x.id = g.category_id)) as r
               from pairplay.games g where g.is_active ${slug ? 'and g.slug = $1' : ''} order by g.sort_order`, slug ? [slug] : [])).map((x) => x.r)
        } else if (table[1] === 'game_categories') {
          rows = await c.q(`select id, slug, name, description, icon, sort_order from pairplay.game_categories where is_active order by sort_order`)
        } else if (table[1] === 'game_questions' && !eq('couple_id') && sel === 'category') {
          rows = await c.q(`select category from pairplay.game_questions where game_id = $1 and is_active and couple_id is null`, [eq('game_id')])
        } else if (table[1] === 'couple_members' && sel.includes('couples!inner')) {
          rows = await c.q(`select m.couple_id, m.role, to_jsonb(cp) as couples from pairplay.couple_members m join pairplay.couples cp on cp.id = m.couple_id where m.user_id = auth.uid() and m.left_at is null`)
        } else if (table[1] === 'couple_members') {
          rows = await c.q(`select m.user_id, m.role, m.joined_at, to_jsonb(p) - 'role' as profiles
                              from pairplay.couple_members m join pairplay.profiles p on p.id = m.user_id where m.couple_id = $1 and m.left_at is null`, [eq('couple_id')])
        } else if (table[1] === 'couple_invitations') {
          rows = await c.q(`select code, expires_at from pairplay.couple_invitations where couple_id = $1 and status = 'pending' and expires_at > now()`, [eq('couple_id')])
        } else if (table[1] === 'love_notes') {
          rows = await c.q(`select id, sender_id, body, is_favorite, reactions, read_at, created_at, image_path, reply_to from pairplay.love_notes where couple_id = $1 order by created_at desc limit ${Math.min(Number(url.searchParams.get('limit')) || 100, 500)}`, [eq('couple_id')])
        } else if (table[1] === 'couple_events') {
          rows = await c.q(`select id, title, kind, to_char(event_date, 'YYYY-MM-DD') as event_date, repeats_yearly, reminder_days_before, notes from pairplay.couple_events where couple_id = $1 order by event_date`, [eq('couple_id')])
        } else if (table[1] === 'notifications') {
          rows = await c.q(`select id, kind, title, body, link, read_at, created_at from pairplay.notifications order by created_at desc limit 50`)
        } else if (table[1] === 'user_favorites') {
          rows = await c.q(`select game_id from pairplay.user_favorites where user_id = auth.uid() and game_id is not null`)
        }
      }
      if (rows) {
        if (single) return json(200, rows[0] ?? null)
        return json(200, rows)
      }
      return json(req.method() === 'GET' ? 200 : 201, single ? null : [])
    }
    return json(404, { message: 'not found in fake backend' })
  }

  return { db, user, handle, log }
}

/** Minimal static server with SPA fallback for a built dist folder. */
export function serveDist(dir, port) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' }
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    let file = path.join(dir, clean)
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, 'index.html') // SPA fallback
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)))
}
