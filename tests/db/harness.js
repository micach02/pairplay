// Test harness: runs the real migrations + seed on PGlite (Postgres in WASM)
// with minimal stand-ins for the Supabase-managed `auth` and `storage` schemas.
import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;

  create schema pairplay;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb,
    email_confirmed_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text, owner uuid default auth.uid()
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
    declare parts text[]; begin
      parts := string_to_array(name, '/');
      return parts[1:array_length(parts, 1) - 1];
    end $$;

  grant usage on schema pairplay, auth, storage to anon, authenticated, service_role;
  grant select, insert, update, delete on all tables in schema storage to authenticated;
  grant select on all tables in schema storage to anon;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  grant execute on all functions in schema storage to anon, authenticated, service_role;
  alter default privileges in schema pairplay grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema pairplay grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema pairplay grant execute on functions to anon, authenticated, service_role;
`

export async function createDb({ seed = true, beforeMigrations = '' } = {}) {
  const db = new PGlite()
  await db.exec(SUPABASE_STUBS)
  if (beforeMigrations) await db.exec(beforeMigrations)
  const dir = path.join(root, 'supabase/migrations')
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'))
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${e.message}`)
    }
  }
  if (seed) await db.exec(fs.readFileSync(path.join(root, 'supabase/seed.sql'), 'utf8'))
  return db
}

export async function createUser(db, name, email = `${name.toLowerCase()}@example.com`) {
  const r = await db.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [email, JSON.stringify({ display_name: name })],
  )
  return r.rows[0].id
}

/** A Supabase-like client acting as `uid` (or anon when null). */
export function client(db, uid) {
  // PGlite exposes ONE connection, so role switches must not interleave between
  // callers. Calls are queued; real Postgres (Supabase) handles true parallelism.
  async function run(sql, params = []) {
    const prev = db.__queue ?? Promise.resolve()
    const job = prev.then(async () => {
      await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`)
      try {
        return await db.query(sql, params)
      } finally {
        await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
      }
    })
    db.__queue = job.catch(() => {})
    return job
  }
  return {
    uid,
    async q(sql, params) {
      return (await run(sql, params)).rows
    },
    /** call pairplay.<fn>(named => args) and return the single value */
    async rpc(fn, args = {}) {
      const keys = Object.keys(args)
      const call = keys.length ? keys.map((k, i) => `${k} => $${i + 1}`).join(', ') : ''
      const params = keys.map((k) => {
        const v = args[k]
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
      })
      const sql = keys.length
        ? `select pairplay.${fn}(${keys.map((k, i) => `${k} => $${i + 1}${typeof args[k] === 'object' && args[k] !== null ? '::jsonb' : ''}`).join(', ')}) as r`
        : `select pairplay.${fn}() as r`
      void call
      const res = await run(sql, params)
      return res.rows[0].r
    },
  }
}

/** Pair two users into an active couple and return the couple id. */
export async function pairUsers(a, b) {
  await a.rpc('create_couple', { p_name: 'Us' })
  const inv = await a.rpc('create_invitation')
  const res = await b.rpc('accept_invitation', { p_code: inv.code })
  if (!res.ok) throw new Error('pairing failed: ' + res.error)
  return res.couple_id
}

export async function gameId(db, slug) {
  return (await db.query(`select id from pairplay.games where slug = $1`, [slug])).rows[0].id
}
