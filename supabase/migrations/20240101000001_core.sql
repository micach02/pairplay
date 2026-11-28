-- =====================================================================
-- PairPlay · Migration 1 · Core: profiles, couples, invitations,
-- settings, notifications, reports + shared helpers
-- =====================================================================
-- Conventions
--  * UUID primary keys, created_at / updated_at on every table.
--  * `text` + CHECK constraints instead of enums (easier to evolve).
--  * Internal helpers live in schema pairplay_private (not exposed by the API).
--  * Every mutation that matters goes through SECURITY DEFINER functions
--    that re-validate identity, membership and state server-side.
-- =====================================================================

-- Everything PairPlay owns lives in its own schema so it can share a Supabase project with other
-- apps without touching (or colliding with) anything in `public`. Expose `pairplay` in
-- Dashboard -> Settings -> API -> Exposed schemas.
create schema if not exists pairplay;
grant usage on schema pairplay to anon, authenticated, service_role;
create schema if not exists pairplay_private;
revoke all on schema pairplay_private from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function pairplay.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Cryptographically strong, unambiguous code generator (no 0/O/1/I).
-- Uses gen_random_uuid() (backed by a CSPRNG) and skips the uuid bytes that
-- carry fixed version / variant bits, so every byte used is fully random.
create or replace function pairplay_private.random_code(p_len int)
returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 symbols
  idx constant int[] := array[0,1,2,3,4,5,9,10,11,12,13,14,15];
  bytes bytea;
  result text := '';
  i int := 0;
begin
  while char_length(result) < p_len loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    for i in 1 .. array_length(idx, 1) loop
      exit when char_length(result) >= p_len;
      result := result || substr(alphabet, (get_byte(bytes, idx[i]) % 32) + 1, 1);
    end loop;
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table pairplay.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  display_name   text not null default '' check (char_length(display_name) <= 60),
  preferred_name text check (char_length(preferred_name) <= 60),
  avatar_url     text,
  bio            text check (char_length(bio) <= 280),
  role           text not null default 'user' check (role in ('user', 'admin')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- couples / members / invitations
-- ---------------------------------------------------------------------
create table pairplay.couples (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default 'Us' check (char_length(name) between 1 and 60),
  created_by   uuid not null references pairplay.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'active', 'unlinked')),
  anniversary  date,
  unlinked_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index couples_created_by_idx on pairplay.couples (created_by);

create table pairplay.couple_members (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references pairplay.couples (id) on delete cascade,
  user_id    uuid not null references pairplay.profiles (id) on delete cascade,
  role       text not null default 'partner' check (role in ('owner', 'partner')),
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, user_id)
);
create index couple_members_couple_idx on pairplay.couple_members (couple_id);
-- One account can belong to only ONE active couple.
create unique index couple_members_one_active_couple
  on pairplay.couple_members (user_id) where left_at is null;

create table pairplay.couple_invitations (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references pairplay.couples (id) on delete cascade,
  invited_by  uuid not null references pairplay.profiles (id) on delete cascade,
  code        text not null unique check (code = upper(code)),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at  timestamptz not null,
  accepted_by uuid references pairplay.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index couple_invitations_couple_idx on pairplay.couple_invitations (couple_id);
create unique index couple_invitations_one_pending
  on pairplay.couple_invitations (couple_id) where status = 'pending';

-- ---------------------------------------------------------------------
-- user settings, notifications, reports, rate limiting
-- ---------------------------------------------------------------------
create table pairplay.user_settings (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null unique references pairplay.profiles (id) on delete cascade,
  notify_game_invites   boolean not null default true,
  notify_love_notes     boolean not null default true,
  notify_daily_question boolean not null default true,
  notify_event_reminders boolean not null default true,
  notify_streak         boolean not null default false,
  sound_effects         boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table pairplay.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references pairplay.profiles (id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text,
  link       text,
  dedupe_key text,
  read_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user_idx on pairplay.notifications (user_id, created_at desc);
create unique index notifications_dedupe_idx on pairplay.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table pairplay.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references pairplay.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('question', 'challenge', 'daily_question', 'note', 'memory', 'bug', 'other')),
  target_id   uuid,
  reason      text not null check (char_length(reason) between 1 and 80),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index reports_status_idx on pairplay.reports (status, created_at desc);
create index reports_reporter_idx on pairplay.reports (reporter_id);

create table pairplay.rate_limit_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  action     text not null,
  created_at timestamptz not null default now()
);
create index rate_limit_events_idx on pairplay.rate_limit_events (user_id, action, created_at desc);
alter table pairplay.rate_limit_events enable row level security; -- no policies = no API access

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','couples','couple_members','couple_invitations','user_settings','notifications','reports']
  loop
    execute format('create trigger set_updated_at before update on pairplay.%I for each row execute function pairplay.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursion).
-- ---------------------------------------------------------------------
create or replace function pairplay.current_couple_id()
returns uuid language sql stable security definer set search_path = pairplay as $$
  select m.couple_id
  from pairplay.couple_members m
  join pairplay.couples c on c.id = m.couple_id
  where m.user_id = auth.uid() and m.left_at is null and c.status in ('pending', 'active')
  limit 1
$$;

create or replace function pairplay.is_couple_member(p_couple_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (
    select 1 from pairplay.couple_members m
    join pairplay.couples c on c.id = m.couple_id
    where m.couple_id = p_couple_id and m.user_id = auth.uid()
      and m.left_at is null and c.status in ('pending', 'active')
  )
$$;

create or replace function pairplay.shares_couple_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (
    select 1 from pairplay.couple_members a
    join pairplay.couple_members b on b.couple_id = a.couple_id
    join pairplay.couples c on c.id = a.couple_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
      and a.left_at is null and b.left_at is null and c.status in ('pending', 'active')
  )
$$;

create or replace function pairplay.is_admin()
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (select 1 from pairplay.profiles where id = auth.uid() and role = 'admin')
$$;

-- Rate limiting that survives rollbacks only when callers RETURN (not raise).
-- Returns true when the action is allowed (and records it).
create or replace function pairplay_private.rate_limit_ok(p_user uuid, p_action text, p_max int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = pairplay as $$
declare n int;
begin
  delete from pairplay.rate_limit_events where created_at < now() - interval '1 day';
  select count(*) into n from pairplay.rate_limit_events
   where user_id = p_user and action = p_action
     and created_at > now() - make_interval(secs => p_window_seconds);
  if n >= p_max then return false; end if;
  insert into pairplay.rate_limit_events (user_id, action) values (p_user, p_action);
  return true;
end $$;

-- Notification helper honouring per-user preferences.
create or replace function pairplay_private.notify(
  p_user uuid, p_kind text, p_title text, p_body text default null,
  p_link text default null, p_dedupe text default null
) returns void language plpgsql security definer set search_path = pairplay as $$
declare s pairplay.user_settings;
begin
  select * into s from pairplay.user_settings where user_id = p_user;
  if found then
    if (p_kind = 'game_invite' and not s.notify_game_invites)
       or (p_kind = 'love_note' and not s.notify_love_notes)
       or (p_kind = 'daily_question' and not s.notify_daily_question)
       or (p_kind = 'event_reminder' and not s.notify_event_reminders)
       or (p_kind = 'streak' and not s.notify_streak) then
      return;
    end if;
  end if;
  insert into pairplay.notifications (user_id, kind, title, body, link, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_link, p_dedupe)
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------
-- New auth user -> profile + settings
-- ---------------------------------------------------------------------
create or replace function pairplay.handle_new_user()
returns trigger language plpgsql security definer set search_path = pairplay as $$
begin
  insert into pairplay.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, 'friend'), '@', 1)
    ), 60),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  ) on conflict (id) do nothing;
  insert into pairplay.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

create trigger pairplay_on_auth_user_created
  after insert on auth.users
  for each row execute function pairplay.handle_new_user();

-- People who already have an account (e.g. from your other app) get a PairPlay profile too.
insert into pairplay.profiles (id, display_name, avatar_url)
select u.id,
       left(coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), nullif(u.raw_user_meta_data ->> 'full_name', ''),
                     nullif(u.raw_user_meta_data ->> 'name', ''), split_part(coalesce(u.email, 'friend'), '@', 1)), 60),
       coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
  from auth.users u
on conflict (id) do nothing;
insert into pairplay.user_settings (user_id) select id from pairplay.profiles on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table pairplay.profiles           enable row level security;
alter table pairplay.couples            enable row level security;
alter table pairplay.couple_members     enable row level security;
alter table pairplay.couple_invitations enable row level security;
alter table pairplay.user_settings      enable row level security;
alter table pairplay.notifications      enable row level security;
alter table pairplay.reports            enable row level security;

-- profiles: yourself, your active partner, or an admin. Never anonymous.
create policy profiles_select on pairplay.profiles for select to authenticated
  using (id = auth.uid() or pairplay.shares_couple_with(id) or pairplay.is_admin());
create policy profiles_update_own on pairplay.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- couples / members: only active members
create policy couples_select on pairplay.couples for select to authenticated
  using (pairplay.is_couple_member(id));
create policy couples_update on pairplay.couples for update to authenticated
  using (pairplay.is_couple_member(id)) with check (pairplay.is_couple_member(id));

create policy couple_members_select on pairplay.couple_members for select to authenticated
  using (pairplay.is_couple_member(couple_id));

-- invitations: visible to the couple's members; written only via RPC
create policy couple_invitations_select on pairplay.couple_invitations for select to authenticated
  using (pairplay.is_couple_member(couple_id));

-- user_settings: own row only
create policy user_settings_select on pairplay.user_settings for select to authenticated using (user_id = auth.uid());
create policy user_settings_update on pairplay.user_settings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- notifications: own only; the user may mark read / delete
create policy notifications_select on pairplay.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on pairplay.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on pairplay.notifications for delete to authenticated using (user_id = auth.uid());

-- reports: anyone authenticated can file one; reporter sees their own; admins see all
create policy reports_insert on pairplay.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select on pairplay.reports for select to authenticated
  using (reporter_id = auth.uid() or pairplay.is_admin());
create policy reports_admin_update on pairplay.reports for update to authenticated
  using (pairplay.is_admin()) with check (pairplay.is_admin());
