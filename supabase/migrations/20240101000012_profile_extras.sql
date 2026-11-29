-- =====================================================================
-- PairPlay · Migration 12 · Profile extras
--   * birthday, love language, mood (emoji + text), cover theme, "favorites" facts
--   * everything is optional and visible only to you and your partner (existing profiles RLS)
--   * validation lives in CHECK constraints + one trigger, so the browser cannot bypass it
-- Additive & idempotent. No existing column or policy changes.
-- =====================================================================

alter table pairplay.profiles
  add column if not exists birthday          date,
  add column if not exists love_language     text,
  add column if not exists status_emoji      text,
  add column if not exists status_text       text,
  add column if not exists status_updated_at timestamptz,
  add column if not exists cover             text not null default 'sunset',
  add column if not exists facts             jsonb not null default '{}'::jsonb;

alter table pairplay.profiles drop constraint if exists profiles_love_language_check;
alter table pairplay.profiles add constraint profiles_love_language_check
  check (love_language is null or love_language in ('words', 'time', 'gifts', 'acts', 'touch'));

alter table pairplay.profiles drop constraint if exists profiles_cover_check;
alter table pairplay.profiles add constraint profiles_cover_check
  check (cover in ('sunset', 'ocean', 'forest', 'lavender', 'midnight', 'rose'));

alter table pairplay.profiles drop constraint if exists profiles_status_check;
alter table pairplay.profiles add constraint profiles_status_check
  check ((status_emoji is null or char_length(status_emoji) <= 16)
     and (status_text  is null or char_length(status_text)  <= 80));

-- Checks that need a subquery or "today" live in a trigger. Trigger functions are not subject to the
-- caller's EXECUTE grants, so no new grants are needed.
create or replace function pairplay_private.profile_extras_guard()
returns trigger language plpgsql as $$
begin
  if jsonb_typeof(new.facts) is distinct from 'object' then
    raise exception 'invalid_facts';
  end if;
  if exists (
    select 1 from jsonb_each(new.facts) e
     where e.key not in ('fav_food', 'fav_song', 'fav_movie', 'fav_place', 'dream_date', 'comfort')
        or jsonb_typeof(e.value) <> 'string'
        or char_length(e.value #>> '{}') > 80
  ) then
    raise exception 'invalid_facts';
  end if;

  if new.birthday is not null and (new.birthday > current_date or new.birthday < date '1900-01-01') then
    raise exception 'invalid_birthday';
  end if;

  -- the mood stamps itself, so "feeling sleepy · 3h ago" cannot be forged or left stale
  if tg_op = 'INSERT' then
    new.status_updated_at := case when new.status_emoji is null and new.status_text is null then null else now() end;
  elsif new.status_emoji is distinct from old.status_emoji or new.status_text is distinct from old.status_text then
    new.status_updated_at := case when new.status_emoji is null and new.status_text is null then null else now() end;
  else
    new.status_updated_at := old.status_updated_at;
  end if;
  return new;
end $$;

drop trigger if exists profiles_extras_guard on pairplay.profiles;
create trigger profiles_extras_guard before insert or update on pairplay.profiles
  for each row execute function pairplay_private.profile_extras_guard();

-- self-service columns (status_updated_at is set by the trigger, never by the client)
grant update (birthday, love_language, status_emoji, status_text, cover, facts) on pairplay.profiles to authenticated;
