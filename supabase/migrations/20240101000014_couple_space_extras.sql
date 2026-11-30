-- =====================================================================
-- PairPlay · Migration 14 · Couple space extras
--   * couples.motto (≤ 120 chars) and couples.cover (colour theme), editable by the couple
--   * our bucket list: pairplay.bucket_items, shared by the two partners of an ACTIVE couple
--       - read-only table for clients; written only through RPCs (length, size cap, rate limit, ownership checked)
--       - a pending couple (partner has not accepted yet) gets `partner_required`, like every shared feature
--   * "erase shared data" on unlink now also erases the bucket list
-- Additive & idempotent. Existing columns, policies and data are untouched.
-- =====================================================================

alter table pairplay.couples
  add column if not exists motto text,
  add column if not exists cover text not null default 'sunset';

alter table pairplay.couples drop constraint if exists couples_motto_check;
alter table pairplay.couples add constraint couples_motto_check check (motto is null or char_length(motto) <= 120);
alter table pairplay.couples drop constraint if exists couples_cover_check;
alter table pairplay.couples add constraint couples_cover_check
  check (cover in ('sunset', 'ocean', 'forest', 'lavender', 'midnight', 'rose'));

-- who may update a couple is decided by the existing couples_update policy; these are the extra editable columns
grant update (motto, cover) on pairplay.couples to authenticated;

-- ---------------------------------------------------------------------
-- Bucket list
-- ---------------------------------------------------------------------
create table if not exists pairplay.bucket_items (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references pairplay.couples (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  done       boolean not null default false,
  done_at    timestamptz,
  done_by    uuid references pairplay.profiles (id) on delete set null,
  created_by uuid references pairplay.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists bucket_items_couple_idx on pairplay.bucket_items (couple_id, created_at);

alter table pairplay.bucket_items enable row level security;
drop policy if exists bucket_items_select on pairplay.bucket_items;
create policy bucket_items_select on pairplay.bucket_items for select to authenticated
  using (pairplay.is_couple_member(couple_id));

revoke all on pairplay.bucket_items from anon, authenticated;
grant select on pairplay.bucket_items to authenticated;
grant all on pairplay.bucket_items to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table pairplay.bucket_items;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- the caller's active couple, or the right error
create or replace function pairplay_private.require_active_couple()
returns uuid language plpgsql stable security definer set search_path = pairplay as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  v := pairplay.current_active_couple_id();
  if v is null then raise exception 'partner_required'; end if;
  return v;
end $$;

create or replace function pairplay.list_bucket_items()
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay_private.require_active_couple();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'done', b.done, 'done_at', b.done_at,
                                        'done_by', b.done_by, 'created_by', b.created_by, 'created_at', b.created_at)
                     order by b.done, case when b.done then null else b.created_at end, b.done_at desc nulls last, b.created_at)
      from pairplay.bucket_items b where b.couple_id = v_couple
  ), '[]'::jsonb);
end $$;

create or replace function pairplay.add_bucket_item(p_title text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid    uuid := auth.uid();
  v_couple uuid := pairplay_private.require_active_couple();
  v_title  text := regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g');
  v_row    pairplay.bucket_items;
begin
  if char_length(v_title) < 1 or char_length(v_title) > 120 then raise exception 'invalid_title'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'bucket_add', 30, 60) then raise exception 'rate_limited'; end if;
  if (select count(*) from pairplay.bucket_items where couple_id = v_couple) >= 100 then raise exception 'bucket_full'; end if;
  if exists (select 1 from pairplay.bucket_items where couple_id = v_couple and lower(title) = lower(v_title)) then raise exception 'already_listed'; end if;

  insert into pairplay.bucket_items (couple_id, title, created_by) values (v_couple, v_title, v_uid) returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'title', v_row.title, 'done', v_row.done, 'done_at', v_row.done_at,
                            'done_by', v_row.done_by, 'created_by', v_row.created_by, 'created_at', v_row.created_at);
end $$;

create or replace function pairplay.set_bucket_item_done(p_id uuid, p_done boolean)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid    uuid := auth.uid();
  v_couple uuid := pairplay_private.require_active_couple();
  v_row    pairplay.bucket_items;
begin
  update pairplay.bucket_items
     set done = coalesce(p_done, false),
         done_at = case when coalesce(p_done, false) then now() end,
         done_by = case when coalesce(p_done, false) then v_uid end
   where id = p_id and couple_id = v_couple
   returning * into v_row;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('id', v_row.id, 'title', v_row.title, 'done', v_row.done, 'done_at', v_row.done_at,
                            'done_by', v_row.done_by, 'created_by', v_row.created_by, 'created_at', v_row.created_at);
end $$;

create or replace function pairplay.delete_bucket_item(p_id uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay_private.require_active_couple();
begin
  delete from pairplay.bucket_items where id = p_id and couple_id = v_couple;
  if not found then raise exception 'not_found'; end if;
end $$;

revoke execute on function pairplay.list_bucket_items(), pairplay.add_bucket_item(text),
  pairplay.set_bucket_item_done(uuid, boolean), pairplay.delete_bucket_item(uuid) from public, anon;
grant execute on function pairplay.list_bucket_items(), pairplay.add_bucket_item(text),
  pairplay.set_bucket_item_done(uuid, boolean), pairplay.delete_bucket_item(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Unlink: "erase shared data" now includes the bucket list (same function as migration 4 + one line)
-- ---------------------------------------------------------------------
create or replace function pairplay.unlink_couple(p_erase_shared boolean default false)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_other uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception 'not_in_couple'; end if;
  select user_id into v_other from pairplay.couple_members
   where couple_id = v_couple and user_id <> v_uid and left_at is null;

  update pairplay.couple_invitations set status = 'revoked' where couple_id = v_couple and status = 'pending';
  update pairplay.game_rooms set status = 'abandoned'
   where couple_id = v_couple and status in ('waiting', 'in_progress');
  update pairplay.couple_members set left_at = now() where couple_id = v_couple and left_at is null;
  update pairplay.couples set status = 'unlinked', unlinked_at = now() where id = v_couple;

  if p_erase_shared then
    delete from pairplay.love_notes where couple_id = v_couple;
    delete from pairplay.memories where couple_id = v_couple;
    delete from pairplay.memory_albums where couple_id = v_couple;
    delete from pairplay.daily_responses where couple_id = v_couple;
    delete from pairplay.challenge_completions where couple_id = v_couple;
    delete from pairplay.couple_events where couple_id = v_couple;
    delete from pairplay.relationship_milestones where couple_id = v_couple;
    delete from pairplay.game_questions where couple_id = v_couple;
    delete from pairplay.challenges where couple_id = v_couple;
    delete from pairplay.bucket_items where couple_id = v_couple;
    delete from pairplay.game_rooms where couple_id = v_couple;
  end if;

  if v_other is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_other, 'pairing', v_name || ' unlinked your couple space',
                               'Your personal account and settings are unchanged. You can start a new couple space any time.', '/pair');
  end if;
end $$;
