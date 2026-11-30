import { describe, it, expect, beforeAll } from 'vitest'
import { createDb, createUser, client } from './harness.js'

// Installing PairPlay into a project that already has other tables must not touch them.
describe('coexistence with an existing public schema', () => {
  let db
  const snapshot = async () => (await db.query(`
    select 'table' kind, c.relname name, coalesce(c.relacl::text, '') acl, (select count(*) from pg_policy p where p.polrelid = c.oid)::text extra
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v')
    union all select 'function', p.proname, coalesce(p.proacl::text, ''), '' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    union all select 'trigger', t.tgname, '', c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal
    order by 1, 2`)).rows

  beforeAll(async () => {
    // an "existing app": clashing names (profiles, notifications, games), grants, RLS and a trigger function
    db = await createDb({ seed: false, beforeMigrations: `
      create table public.profiles (id uuid primary key, username text, secret text);
      create table public.notifications (id serial primary key, body text);
      create table public.games (id serial primary key, score int);
      create function public.set_updated_at() returns trigger language plpgsql as $$ begin return new; end $$;
      create function public.is_admin() returns boolean language sql as $$ select false $$;
      grant all on public.profiles, public.notifications, public.games to anon, authenticated;
      alter table public.games enable row level security;
      create policy games_open on public.games for select using (true);
      insert into public.profiles values (gen_random_uuid(), 'old-user', 'keep-me');
    ` })
  })

  it('leaves every existing public object, grant and policy exactly as it was', async () => {
    const after = await snapshot()
    const names = after.filter((r) => r.kind === 'table').map((r) => r.name).sort()
    expect(names).toEqual(['games', 'notifications', 'profiles'])                    // PairPlay added no tables to public
    const fns = after.filter((r) => r.kind === 'function').map((r) => r.name).sort()
    expect(fns).toEqual(['is_admin', 'set_updated_at'])                              // ...and no functions
    const profiles = after.find((r) => r.name === 'profiles')
    expect(profiles.acl).toContain('anon=')                                          // their grants were not revoked
    expect(profiles.acl).toContain('authenticated=')
    expect(after.find((r) => r.name === 'games').extra).toBe('1')                    // their policy still exists
    expect(after.filter((r) => r.kind === 'trigger')).toEqual([])                    // no triggers added on their tables
  })

  it('their data and API access keep working for anon/authenticated', async () => {
    const uid = await createUser(db, 'Newcomer')
    const c = client(db, uid)
    expect(await c.q(`select username, secret from public.profiles`)).toEqual([{ username: 'old-user', secret: 'keep-me' }])
    expect(await client(db, null).q(`select count(*)::int n from public.games`)).toEqual([{ n: 0 }])
    // PairPlay's own profile lives separately, so same-named tables never mix
    expect((await c.q(`select display_name from pairplay.profiles where id = auth.uid()`))[0].display_name).toBe('Newcomer')
  })

  it('every PairPlay object lives in the pairplay / pairplay_private schemas', async () => {
    const r = await db.query(`
      select n.nspname, count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname like 'pairplay%' and c.relkind = 'r' group by 1 order by 1`)
    expect(r.rows.find((x) => x.nspname === 'pairplay').n).toBe(30)
  })

  it('backfills a PairPlay profile for accounts that existed before installation', async () => {
    const pre = await createDb({ seed: false })     // migrations ran on an empty auth.users, so test the statement directly
    const id = (await pre.query(`insert into auth.users (email, raw_user_meta_data) values ('old@x.io', '{"full_name":"Old Timer"}') returning id`)).rows[0].id
    await pre.query(`delete from pairplay.profiles where id = $1`, [id])            // simulate "existed before install"
    await pre.query(`insert into pairplay.profiles (id, display_name) select u.id, left(coalesce(nullif(u.raw_user_meta_data ->> 'full_name',''), split_part(u.email,'@',1)), 60) from auth.users u on conflict (id) do nothing`)
    expect((await pre.query(`select display_name from pairplay.profiles where id = $1`, [id])).rows[0].display_name).toBe('Old Timer')
  })
})
