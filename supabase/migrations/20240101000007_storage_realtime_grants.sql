-- =====================================================================
-- PairPlay · Migration 7 · Storage, Realtime, least-privilege grants, admin
-- =====================================================================

-- Safe uuid cast used by storage / realtime policies (never raises).
create or replace function pairplay.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Admin statistics (admins only)
-- ---------------------------------------------------------------------
create or replace function pairplay.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = pairplay as $$
begin
  if not pairplay.is_admin() then raise exception 'not_authorized'; end if;
  return jsonb_build_object(
    'users', (select count(*) from pairplay.profiles),
    'new_users_7d', (select count(*) from pairplay.profiles where created_at > now() - interval '7 days'),
    'couples_active', (select count(*) from pairplay.couples where status = 'active'),
    'rooms_total', (select count(*) from pairplay.game_rooms),
    'rooms_completed', (select count(*) from pairplay.game_rooms where status = 'completed'),
    'rooms_7d', (select count(*) from pairplay.game_rooms where created_at > now() - interval '7 days'),
    'games_active', (select count(*) from pairplay.games where is_active),
    'questions_active', (select count(*) from pairplay.game_questions where is_active and couple_id is null),
    'challenges_active', (select count(*) from pairplay.challenges where is_active and couple_id is null),
    'open_reports', (select count(*) from pairplay.reports where status = 'open'),
    'top_games', (select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'plays', t.n) order by t.n desc), '[]'::jsonb) from (
                    select g.title, count(*) n from pairplay.game_rooms r join pairplay.games g on g.id = r.game_id
                     group by g.title order by n desc limit 5) t)
  );
end $$;

-- ---------------------------------------------------------------------
-- Storage buckets
--   pairplay-memories : PRIVATE, 8 MB, images only, folder = couple_id
--   pairplay-avatars  : public-read (profile pictures), 2 MB, folder = user_id
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('pairplay-memories', 'pairplay-memories', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('pairplay-avatars',  'pairplay-avatars',  true,  2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy pairplay_memories_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'pairplay-memories' and pairplay.is_couple_member(pairplay.try_uuid((storage.foldername(name))[1])));
create policy pairplay_memories_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pairplay-memories' and pairplay.is_couple_member(pairplay.try_uuid((storage.foldername(name))[1])));
create policy pairplay_memories_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pairplay-memories' and pairplay.is_couple_member(pairplay.try_uuid((storage.foldername(name))[1])) and owner = auth.uid());

create policy pairplay_avatars_objects_select on storage.objects for select to public using (bucket_id = 'pairplay-avatars');
create policy pairplay_avatars_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pairplay-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy pairplay_avatars_objects_update on storage.objects for update to authenticated
  using (bucket_id = 'pairplay-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy pairplay_avatars_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pairplay-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- Realtime: publish the tables clients subscribe to (RLS still applies)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['game_rooms', 'game_players', 'game_rounds', 'game_answers', 'game_scores',
                             'love_notes', 'notifications', 'couples', 'couple_members']
    loop
      begin
        execute format('alter publication supabase_realtime add table pairplay.%I', t);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;

-- Private Realtime channels (broadcast reactions + presence) are authorised
-- through RLS on realtime.messages:  topic "room:<room_id>" and "couple:<couple_id>".
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy pairplay_realtime_read on realtime.messages for select to authenticated using (
      (realtime.topic() like 'room:%' and pairplay.is_room_player(pairplay.try_uuid(substr(realtime.topic(), 6))))
      or (realtime.topic() like 'couple:%' and pairplay.is_couple_member(pairplay.try_uuid(substr(realtime.topic(), 8)))))$p$;
    execute $p$create policy pairplay_realtime_write on realtime.messages for insert to authenticated with check (
      (realtime.topic() like 'room:%' and pairplay.is_room_player(pairplay.try_uuid(substr(realtime.topic(), 6))))
      or (realtime.topic() like 'couple:%' and pairplay.is_couple_member(pairplay.try_uuid(substr(realtime.topic(), 8)))))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Least-privilege grants
-- RLS decides WHICH rows; these grants decide WHICH operations / columns.
-- ---------------------------------------------------------------------
revoke all on all tables in schema pairplay from anon, authenticated;
grant all on all tables in schema pairplay to service_role;
grant all on all sequences in schema pairplay to service_role;
revoke all on all sequences in schema pairplay from anon, authenticated;

grant select on
  pairplay.profiles, pairplay.couples, pairplay.couple_members, pairplay.couple_invitations,
  pairplay.user_settings, pairplay.notifications, pairplay.reports,
  pairplay.game_categories, pairplay.games, pairplay.game_questions, pairplay.game_question_options,
  pairplay.game_question_keys, pairplay.user_favorites,
  pairplay.game_rooms, pairplay.game_players, pairplay.game_rounds, pairplay.game_answers, pairplay.game_scores,
  pairplay.daily_questions, pairplay.daily_responses, pairplay.challenges, pairplay.challenge_completions,
  pairplay.love_notes, pairplay.memory_albums, pairplay.memories, pairplay.couple_events, pairplay.relationship_milestones
to authenticated;

-- self-service columns only (role, status, ownership columns are NOT writable)
grant update (display_name, preferred_name, avatar_url, bio) on pairplay.profiles to authenticated;
grant update (name, anniversary) on pairplay.couples to authenticated;
grant update (notify_game_invites, notify_love_notes, notify_daily_question, notify_event_reminders, notify_streak, sound_effects)
  on pairplay.user_settings to authenticated;
grant update (read_at) on pairplay.notifications to authenticated;
grant delete on pairplay.notifications to authenticated;
grant insert on pairplay.reports to authenticated;
grant update (status) on pairplay.reports to authenticated;           -- admin-only via RLS

-- catalogue (admin) + custom couple content (own couple) — RLS enforces who
grant insert, update, delete on
  pairplay.game_categories, pairplay.games, pairplay.game_questions, pairplay.game_question_options,
  pairplay.game_question_keys, pairplay.daily_questions, pairplay.challenges
to authenticated;

grant insert, delete on pairplay.user_favorites to authenticated;
grant delete on pairplay.love_notes to authenticated;
grant insert, delete on pairplay.memory_albums to authenticated;
grant update (name) on pairplay.memory_albums to authenticated;
grant insert, delete on pairplay.memories to authenticated;
grant update (caption, memory_date, album_id, is_favorite) on pairplay.memories to authenticated;
grant insert, delete on pairplay.couple_events to authenticated;
grant update (title, kind, event_date, repeats_yearly, reminder_days_before, notes) on pairplay.couple_events to authenticated;

-- Functions: nothing is callable by anon; signed-in users may call the public API.
revoke execute on all functions in schema pairplay from public, anon;
grant execute on all functions in schema pairplay to authenticated;
alter default privileges in schema pairplay revoke execute on functions from public, anon;

revoke execute on function pairplay.admin_prepare_account_deletion(uuid) from authenticated;
grant execute on function pairplay.admin_prepare_account_deletion(uuid) to service_role;

-- pairplay_private is NOT part of the API. Only three tiny read-only helpers that RLS
-- policies evaluate as the invoking user are executable; everything else there
-- (award, reveal_round, notify, ...) is reachable only through SECURITY DEFINER RPCs.
revoke execute on all functions in schema pairplay_private from public, anon, authenticated;
alter default privileges in schema pairplay_private revoke execute on functions from public, anon, authenticated;
grant usage on schema pairplay_private to authenticated;
grant execute on function
  pairplay_private.controls_player(uuid, uuid),
  pairplay_private.round_answers_visible(uuid),
  pairplay_private.has_answered_daily(uuid, date, uuid)
to authenticated;
