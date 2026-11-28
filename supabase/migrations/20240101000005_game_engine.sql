-- =====================================================================
-- PairPlay · Migration 5 · Multiplayer game engine (server-authoritative)
-- =====================================================================
-- PostgreSQL is the single source of truth. Clients never write to the
-- game_* tables directly; they call these SECURITY DEFINER functions which
--   * identify the caller from the JWT (auth.uid()),
--   * check room membership / seat control / turn,
--   * lock the room row (FOR UPDATE) to serialise concurrent requests,
--   * validate input and the state transition,
--   * compute scores on the server.
-- Supabase Realtime then broadcasts the resulting row changes.
--
-- Engines:  match_choice | trivia | guess_subject | compare_judge |
--           open_share | truth_dare | profile_quiz
-- Rounds:   pending -> active -> revealed            (or -> skipped)
--           truth_dare: awaiting_pick -> active -> revealed
-- =====================================================================

-- ---------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------
create or replace function pairplay_private.touch_room(p_room_id uuid)
returns void language sql security definer set search_path = pairplay as $$
  update pairplay.game_rooms
     set last_activity_at = now(),
         expires_at = greatest(expires_at, now() + interval '3 hours')
   where id = p_room_id and status in ('waiting', 'in_progress');
$$;

create or replace function pairplay_private.expire_room_if_needed(p_room_id uuid)
returns void language sql security definer set search_path = pairplay as $$
  update pairplay.game_rooms set status = 'expired'
   where id = p_room_id and status in ('waiting', 'in_progress') and expires_at < now();
$$;

create or replace function pairplay_private.round_deadline(p_room pairplay.game_rooms)
returns timestamptz language sql stable as $$
  select case when coalesce((p_room.settings ->> 'timer')::int, 0) > 0
              then now() + make_interval(secs => (p_room.settings ->> 'timer')::int) end
$$;

create or replace function pairplay_private.award(p_room uuid, p_player uuid, p_points int, p_correct boolean)
returns void language sql security definer set search_path = pairplay as $$
  update pairplay.game_scores
     set points = points + p_points,
         correct_count = correct_count + case when p_correct then 1 else 0 end
   where room_id = p_room and player_id = p_player;
$$;

-- Make a round live (or ready for a Truth/Dare pick).
create or replace function pairplay_private.activate_round(p_room pairplay.game_rooms, p_round_no int)
returns void language plpgsql security definer set search_path = pairplay as $$
begin
  update pairplay.game_rounds
     set status = case when question_id is null then 'awaiting_pick' else 'active' end,
         started_at = now(),
         deadline_at = case when question_id is null then null else pairplay_private.round_deadline(p_room) end
   where room_id = p_room.id and round_no = p_round_no;
end $$;

-- Reveal answers and compute scores. Idempotent: only acts on 'active' rounds.
create or replace function pairplay_private.reveal_round(p_round_id uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_round pairplay.game_rounds;
  v_room  pairplay.game_rooms;
  v_game  pairplay.games;
  v_q     pairplay.game_questions;
  v_key   pairplay.game_question_keys;
  a       record;
  v_count int;
  v_matched boolean := null;
  v_needs boolean := false;
  v_same boolean;
begin
  select * into v_round from pairplay.game_rounds where id = p_round_id for update;
  if not found or v_round.status <> 'active' then return; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id;
  select * into v_game from pairplay.games where id = v_room.game_id;
  select * into v_q from pairplay.game_questions where id = v_round.question_id;
  select * into v_key from pairplay.game_question_keys where question_id = v_q.id;
  select count(*) into v_count from pairplay.game_answers where round_id = p_round_id;
  select count(distinct coalesce(option_id::text, '')) = 1 into v_same from pairplay.game_answers where round_id = p_round_id;

  if v_game.engine = 'match_choice' or (v_game.engine = 'compare_judge' and v_q.question_type = 'choice') then
    if v_count = 2 and v_same then
      v_matched := true;
      for a in select * from pairplay.game_answers where round_id = p_round_id loop
        update pairplay.game_answers set is_correct = true, points = v_q.points where id = a.id;
        perform pairplay_private.award(v_room.id, a.player_id, v_q.points, true);
      end loop;
    else
      v_matched := false;
    end if;

  elsif v_game.engine = 'trivia' then
    for a in select * from pairplay.game_answers where round_id = p_round_id loop
      if v_key.correct_option_id is not null and a.option_id = v_key.correct_option_id then
        update pairplay.game_answers set is_correct = true, points = v_q.points where id = a.id;
        perform pairplay_private.award(v_room.id, a.player_id, v_q.points, true);
      else
        update pairplay.game_answers set is_correct = false where id = a.id;
      end if;
    end loop;

  elsif v_game.engine = 'guess_subject' then
    if v_count < 2 then
      v_matched := false;
    elsif v_q.question_type = 'choice' then
      v_matched := v_same;
      if v_matched then
        for a in select * from pairplay.game_answers where round_id = p_round_id and player_id <> v_round.subject_player_id loop
          update pairplay.game_answers set is_correct = true, points = v_q.points where id = a.id;
          perform pairplay_private.award(v_room.id, a.player_id, v_q.points, true);
        end loop;
      end if;
    else
      v_needs := true;      -- free text: the subject judges the guess
    end if;

  elsif v_game.engine = 'compare_judge' then
    if v_count < 2 then v_matched := false; else v_needs := true; end if;
  end if;

  if v_game.engine in ('match_choice', 'trivia', 'guess_subject', 'compare_judge') then
    update pairplay.game_scores set rounds_played = rounds_played + 1
     where room_id = v_room.id and player_id in (select player_id from pairplay.game_answers where round_id = p_round_id);
  end if;

  update pairplay.game_rounds
     set status = 'revealed', revealed_at = now(), matched = v_matched, needs_judge = v_needs
   where id = p_round_id;
end $$;

create or replace function pairplay_private.complete_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid;
begin
  update pairplay.game_rooms set status = 'completed', completed_at = now(), last_activity_at = now()
   where id = p_room_id and status = 'in_progress'
  returning couple_id into v_couple;
  if v_couple is not null then
    perform pairplay_private.sync_milestones(v_couple);
  end if;
end $$;

-- Does the caller control a seat in this room? (Together mode: the host controls both.)
create or replace function pairplay_private.controls_player(p_player_id uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (select 1 from pairplay.game_players where id = p_player_id and controller_id = p_user)
$$;

-- Answers become visible to the whole room only after the reveal. Profile
-- quizzes additionally hold every answer back until the quiz is complete.
create or replace function pairplay_private.round_answers_visible(p_round_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (
    select 1 from pairplay.game_rounds r
    join pairplay.game_rooms m on m.id = r.room_id
    join pairplay.games g on g.id = m.game_id
    where r.id = p_round_id and r.status = 'revealed'
      and (g.engine <> 'profile_quiz' or m.status = 'completed')
  )
$$;

drop policy if exists answers_select on pairplay.game_answers;
create policy answers_select on pairplay.game_answers for select to authenticated using (
  pairplay.is_room_player(room_id)
  and (pairplay_private.controls_player(player_id, auth.uid()) or pairplay_private.round_answers_visible(round_id))
);

-- ---------------------------------------------------------------------
-- Room lifecycle
-- ---------------------------------------------------------------------
create or replace function pairplay.create_room(
  p_game_id uuid, p_mode text, p_settings jsonb default '{}'::jsonb, p_guest_name text default null
) returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_game pairplay.games;
  v_couple uuid;
  v_couple_status text;
  v_prof pairplay.profiles;
  v_room pairplay.game_rooms;
  v_code text;
  v_rounds int;
  v_timer int;
  v_settings jsonb;
  v_tries int := 0;
  v_set jsonb := coalesce(p_settings, '{}'::jsonb);
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_game from pairplay.games where id = p_game_id and is_active;
  if not found then raise exception 'game_not_found'; end if;
  if v_game.engine = 'challenges' then raise exception 'invalid_game'; end if;
  if p_mode not in ('ldr', 'together') then raise exception 'invalid_mode'; end if;
  if not (p_mode = any (v_game.supported_modes)) then raise exception 'mode_not_supported'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'create_room', 40, 3600) then raise exception 'rate_limited'; end if;

  v_couple := pairplay.current_couple_id();
  if v_couple is not null then
    select status into v_couple_status from pairplay.couples where id = v_couple;
  end if;
  if p_mode = 'ldr' and (v_couple is null or v_couple_status <> 'active') then
    raise exception 'couple_required';
  end if;

  v_rounds := v_game.default_rounds;
  if jsonb_typeof(v_set -> 'rounds') = 'number' then
    v_rounds := least(greatest((v_set ->> 'rounds')::numeric::int, 3), 30);
  end if;
  v_timer := coalesce(v_game.timer_seconds, 0);
  if jsonb_typeof(v_set -> 'timer') = 'number' then
    v_timer := least(greatest((v_set ->> 'timer')::numeric::int, 0), 120);
    if v_timer between 1 and 4 then v_timer := 5; end if;
  end if;
  v_settings := jsonb_build_object('timer', v_timer);
  if jsonb_typeof(v_set -> 'category') = 'string' and char_length(v_set ->> 'category') <= 40
     and (v_set ->> 'category') not in ('', 'all') then
    v_settings := v_settings || jsonb_build_object('category', v_set ->> 'category');
  end if;
  if jsonb_typeof(v_set -> 'difficulty') = 'string' and (v_set ->> 'difficulty') in ('easy', 'medium', 'spicy') then
    v_settings := v_settings || jsonb_build_object('difficulty', v_set ->> 'difficulty');
  end if;

  select * into v_prof from pairplay.profiles where id = v_uid;

  loop
    v_code := pairplay_private.random_code(6);
    begin
      insert into pairplay.game_rooms (code, game_id, host_id, couple_id, mode, settings, total_rounds, expires_at)
      values (v_code, v_game.id, v_uid, v_couple, p_mode, v_settings, v_rounds, now() + interval '3 hours')
      returning * into v_room;
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries > 5 then raise; end if;
    end;
  end loop;

  insert into pairplay.game_players (room_id, user_id, controller_id, seat, display_name, avatar_url, is_ready)
  values (v_room.id, v_uid, v_uid, 1, left(coalesce(nullif(v_prof.preferred_name, ''), nullif(v_prof.display_name, ''), 'Player'), 40), v_prof.avatar_url, true);

  if p_mode = 'together' then
    insert into pairplay.game_players (room_id, user_id, controller_id, seat, display_name, is_guest, is_ready)
    values (v_room.id, null, v_uid, 2, left(coalesce(nullif(btrim(p_guest_name), ''), 'Partner'), 40), true, true);
  else
    perform pairplay_private.notify(
      (select user_id from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1),
      'game_invite',
      coalesce(nullif(v_prof.preferred_name, ''), v_prof.display_name) || ' wants to play ' || v_game.title || ' 🎮',
      'Tap to join the room.', '/room/' || v_code,
      'room-' || v_room.id::text);
  end if;

  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code);
end $$;

-- Idempotent: returns ok for a player who is already seated (reconnect).
create or replace function pairplay.join_room(p_code text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_room pairplay.game_rooms;
  v_prof pairplay.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'join_room', 40, 600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  select * into v_room from pairplay.game_rooms where code = v_code for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;

  if pairplay_private.is_room_participant(v_room.id, v_uid) then
    perform pairplay_private.expire_room_if_needed(v_room.id);
    update pairplay.game_players set last_seen_at = now() where room_id = v_room.id and user_id = v_uid;
    return jsonb_build_object('ok', true, 'room_id', v_room.id);
  end if;

  if v_room.status in ('waiting', 'in_progress') and v_room.expires_at < now() then
    update pairplay.game_rooms set status = 'expired' where id = v_room.id;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_room.status = 'expired' then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if v_room.status in ('completed', 'abandoned') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;

  -- Only the host's own partner may join a couple room.
  if v_room.mode <> 'ldr' or v_room.couple_id is null or not pairplay.is_couple_member(v_room.couple_id) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  if v_room.status <> 'waiting' then return jsonb_build_object('ok', false, 'error', 'in_progress'); end if;
  if exists (select 1 from pairplay.game_players where room_id = v_room.id and seat = 2) then
    return jsonb_build_object('ok', false, 'error', 'room_full');
  end if;

  select * into v_prof from pairplay.profiles where id = v_uid;
  insert into pairplay.game_players (room_id, user_id, controller_id, seat, display_name, avatar_url)
  values (v_room.id, v_uid, v_uid, 2, left(coalesce(nullif(v_prof.preferred_name, ''), nullif(v_prof.display_name, ''), 'Player'), 40), v_prof.avatar_url);
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('ok', true, 'room_id', v_room.id);
end $$;

create or replace function pairplay.set_ready(p_room_id uuid, p_ready boolean)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_room pairplay.game_rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id for update;
  if not found or not pairplay_private.is_room_participant(p_room_id, auth.uid()) then raise exception 'not_authorized'; end if;
  if v_room.status <> 'waiting' then raise exception 'invalid_state'; end if;
  update pairplay.game_players set is_ready = coalesce(p_ready, false)
   where room_id = p_room_id and user_id = auth.uid();
  perform pairplay_private.touch_room(p_room_id);
end $$;

create or replace function pairplay.leave_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_room pairplay.game_rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id for update;
  if not found or not pairplay_private.is_room_participant(p_room_id, auth.uid()) then raise exception 'not_authorized'; end if;
  if v_room.host_id = auth.uid() then
    if v_room.status = 'waiting' then
      update pairplay.game_rooms set status = 'abandoned' where id = p_room_id;
    end if;
  elsif v_room.status = 'waiting' then
    delete from pairplay.game_players where room_id = p_room_id and user_id = auth.uid();
  end if;
end $$;

-- Host ends a game for everyone.
create or replace function pairplay.cancel_room(p_room_id uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_room pairplay.game_rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id for update;
  if not found or v_room.host_id <> auth.uid() then raise exception 'not_authorized'; end if;
  if v_room.status in ('waiting', 'in_progress') then
    update pairplay.game_rooms set status = 'abandoned', last_activity_at = now() where id = p_room_id;
  end if;
end $$;

create or replace function pairplay.start_game(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_room pairplay.game_rooms;
  v_game pairplay.games;
  v_count int;
  v_total int;
  v_cat text;
  v_diff text;
  v_p1 uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id for update;
  if not found or v_room.host_id <> v_uid then raise exception 'not_authorized'; end if;
  if v_room.status = 'in_progress' then return jsonb_build_object('status', 'already_started'); end if;
  if v_room.status <> 'waiting' or v_room.expires_at < now() then raise exception 'invalid_state'; end if;

  if (select count(*) from pairplay.game_players where room_id = p_room_id) < 2 then raise exception 'waiting_for_partner'; end if;
  if exists (select 1 from pairplay.game_players where room_id = p_room_id and user_id is distinct from v_room.host_id and not is_ready) then
    raise exception 'players_not_ready';
  end if;

  select * into v_game from pairplay.games where id = v_room.game_id;
  v_total := v_room.total_rounds;
  v_cat := v_room.settings ->> 'category';
  v_diff := v_room.settings ->> 'difficulty';

  insert into pairplay.game_scores (room_id, player_id) select p_room_id, id from pairplay.game_players where room_id = p_room_id;

  if v_game.engine = 'truth_dare' then
    select id into v_p1 from pairplay.game_players where room_id = p_room_id and seat = 1;
    insert into pairplay.game_rounds (room_id, round_no, status, subject_player_id) values (p_room_id, 1, 'pending', v_p1);
  else
    with picked as (
      select q.id, row_number() over (order by (q.couple_id is not null) desc, random()) rn
        from pairplay.game_questions q
       where q.game_id = v_room.game_id and q.is_active
         and (q.couple_id is null or q.couple_id = v_room.couple_id)
         and (v_cat is null or q.category = v_cat)
         and (v_diff is null or q.difficulty = v_diff)
    )
    insert into pairplay.game_rounds (room_id, round_no, question_id, status, subject_player_id)
    select p_room_id, p.rn, p.id, 'pending',
           case when v_game.engine = 'guess_subject'
                then (select gp.id from pairplay.game_players gp where gp.room_id = p_room_id and gp.seat = ((p.rn - 1) % 2) + 1) end
      from picked p where p.rn <= v_total;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'no_questions'; end if;
    if v_count < v_total then
      update pairplay.game_rooms set total_rounds = v_count where id = p_room_id;
    end if;
  end if;

  update pairplay.game_rooms
     set status = 'in_progress', started_at = now(), current_round = 1, last_activity_at = now(),
         expires_at = now() + interval '3 hours'
   where id = p_room_id returning * into v_room;
  perform pairplay_private.activate_round(v_room, 1);
  return jsonb_build_object('status', 'started');
end $$;

-- ---------------------------------------------------------------------
-- Gameplay
-- ---------------------------------------------------------------------
create or replace function pairplay.submit_answer(
  p_round_id uuid, p_player_id uuid, p_option_id uuid default null, p_text text default null
) returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
  v_player pairplay.game_players;
  v_game pairplay.games;
  v_q pairplay.game_questions;
  v_text text;
  v_count int;
  v_players int;
  v_inserted boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  -- Serialise every mutation of a room by locking its row first.
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;

  select * into v_player from pairplay.game_players where id = p_player_id and room_id = v_room.id;
  if not found or v_player.controller_id <> v_uid then raise exception 'not_authorized'; end if;
  -- Duplicate / retried submission is a harmless no-op, even if the room has since moved on
  -- (a client that lost its connection may retry after the game already completed).
  if exists (select 1 from pairplay.game_answers where round_id = v_round.id and player_id = p_player_id) then
    return jsonb_build_object('status', 'already_answered');
  end if;
  if v_room.status <> 'in_progress' then raise exception 'room_not_active'; end if;
  if v_round.status <> 'active' then raise exception 'round_closed'; end if;
  if v_round.deadline_at is not null and now() > v_round.deadline_at + interval '2 seconds' then
    raise exception 'time_up';
  end if;

  select * into v_game from pairplay.games where id = v_room.game_id;
  if v_game.engine = 'truth_dare' then raise exception 'invalid_action'; end if;
  select * into v_q from pairplay.game_questions where id = v_round.question_id;

  -- Turn rule for sequential games (Guess My Answer): the subject answers first.
  if coalesce((v_game.config ->> 'sequential')::boolean, false)
     and v_round.subject_player_id is not null and p_player_id <> v_round.subject_player_id
     and not exists (select 1 from pairplay.game_answers where round_id = v_round.id and player_id = v_round.subject_player_id) then
    raise exception 'wait_for_subject';
  end if;

  if v_q.question_type = 'choice' then
    if p_option_id is null or not exists (select 1 from pairplay.game_question_options o where o.id = p_option_id and o.question_id = v_q.id) then
      raise exception 'invalid_option';
    end if;
    v_text := null;
  else
    v_text := btrim(coalesce(p_text, ''));
    if char_length(v_text) < 1 or char_length(v_text) > 500 then raise exception 'invalid_answer'; end if;
    p_option_id := null;
  end if;

  insert into pairplay.game_answers (round_id, room_id, player_id, option_id, answer_text)
  values (v_round.id, v_room.id, p_player_id, p_option_id, v_text)
  on conflict (round_id, player_id) do nothing;
  get diagnostics v_count = row_count;
  v_inserted := v_count > 0;

  select count(*) into v_count from pairplay.game_answers where round_id = v_round.id;
  select count(*) into v_players from pairplay.game_players where room_id = v_room.id;
  update pairplay.game_rounds set answer_count = v_count where id = v_round.id;
  if v_count >= v_players then
    perform pairplay_private.reveal_round(v_round.id);
  end if;
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('status', case when v_count >= v_players then 'revealed' else 'waiting' end);
end $$;

-- The subject (or, for shared-memory games, either partner) rules on free-text answers.
create or replace function pairplay.judge_round(p_round_id uuid, p_matched boolean)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
  v_game pairplay.games;
  v_q pairplay.game_questions;
  a record;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not pairplay_private.is_room_participant(v_room.id, v_uid) then raise exception 'not_authorized'; end if;
  if v_room.status <> 'in_progress' then raise exception 'room_not_active'; end if;
  if v_round.status <> 'revealed' or not v_round.needs_judge then raise exception 'invalid_action'; end if;
  if v_round.matched is not null then return jsonb_build_object('status', 'already_judged'); end if;

  select * into v_game from pairplay.games where id = v_room.game_id;
  select * into v_q from pairplay.game_questions where id = v_round.question_id;
  if v_game.engine = 'guess_subject' and not pairplay_private.controls_player(v_round.subject_player_id, v_uid) then
    raise exception 'not_authorized';          -- only the person the question is about can judge
  end if;

  update pairplay.game_rounds set matched = coalesce(p_matched, false) where id = v_round.id;
  if coalesce(p_matched, false) then
    for a in select * from pairplay.game_answers
              where round_id = v_round.id
                and (v_game.engine = 'compare_judge' or player_id <> v_round.subject_player_id) loop
      update pairplay.game_answers set is_correct = true, points = v_q.points where id = a.id;
      perform pairplay_private.award(v_room.id, a.player_id, v_q.points, true);
    end loop;
  end if;
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('status', 'judged');
end $$;

-- Skipping is always free: no points awarded or removed, answers stay hidden.
create or replace function pairplay.skip_round(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not pairplay_private.is_room_participant(v_room.id, auth.uid()) then raise exception 'not_authorized'; end if;
  if v_room.status <> 'in_progress' then raise exception 'room_not_active'; end if;
  if v_round.status not in ('active', 'awaiting_pick') then return jsonb_build_object('status', 'noop'); end if;
  update pairplay.game_rounds set status = 'skipped', revealed_at = now(), matched = null, needs_judge = false where id = v_round.id;
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('status', 'skipped');
end $$;

-- When the countdown reaches zero any player may close the round.
create or replace function pairplay.resolve_timeout(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not pairplay_private.is_room_participant(v_room.id, auth.uid()) then raise exception 'not_authorized'; end if;
  if v_room.status <> 'in_progress' or v_round.status <> 'active' then return jsonb_build_object('status', 'noop'); end if;
  if v_round.deadline_at is null or now() < v_round.deadline_at then return jsonb_build_object('status', 'not_yet'); end if;
  perform pairplay_private.reveal_round(v_round.id);
  return jsonb_build_object('status', 'revealed');
end $$;

-- Move on. Safe to call from both devices at once: only the first call for a
-- given round number has an effect.
create or replace function pairplay.advance_round(p_room_id uuid, p_from_round_no int)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_room pairplay.game_rooms;
  v_game pairplay.games;
  v_cur pairplay.game_rounds;
  v_next int;
  v_subject uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id for update;
  if not found or not pairplay_private.is_room_participant(p_room_id, auth.uid()) then raise exception 'not_authorized'; end if;
  if v_room.status <> 'in_progress' then return jsonb_build_object('status', 'noop'); end if;
  if v_room.current_round <> p_from_round_no then return jsonb_build_object('status', 'noop'); end if;

  select * into v_cur from pairplay.game_rounds where room_id = p_room_id and round_no = v_room.current_round;
  if v_cur.status not in ('revealed', 'skipped') then raise exception 'round_not_finished'; end if;
  if v_cur.status = 'revealed' and v_cur.needs_judge and v_cur.matched is null then raise exception 'judgement_required'; end if;

  if v_room.current_round >= v_room.total_rounds then
    perform pairplay_private.complete_room(p_room_id);
    return jsonb_build_object('status', 'completed');
  end if;

  select * into v_game from pairplay.games where id = v_room.game_id;
  v_next := v_room.current_round + 1;
  if v_game.engine = 'truth_dare' then
    select id into v_subject from pairplay.game_players where room_id = p_room_id and seat = ((v_next - 1) % 2) + 1;
    insert into pairplay.game_rounds (room_id, round_no, status, subject_player_id) values (p_room_id, v_next, 'pending', v_subject);
  end if;
  update pairplay.game_rooms set current_round = v_next where id = p_room_id returning * into v_room;
  perform pairplay_private.activate_round(v_room, v_next);
  perform pairplay_private.touch_room(p_room_id);
  return jsonb_build_object('status', 'advanced', 'round_no', v_next);
end $$;

-- Truth or Dare ---------------------------------------------------------
create or replace function pairplay.td_pick(p_round_id uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
  v_kind text := lower(coalesce(p_kind, ''));
  v_qid uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_kind not in ('truth', 'dare', 'random') then raise exception 'invalid_action'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if v_room.status <> 'in_progress' then raise exception 'room_not_active'; end if;
  if not pairplay_private.controls_player(v_round.subject_player_id, v_uid) then raise exception 'not_your_turn'; end if;
  if v_round.status <> 'awaiting_pick' then return jsonb_build_object('status', 'noop'); end if;
  if v_kind = 'random' then v_kind := case when random() < 0.5 then 'truth' else 'dare' end; end if;

  select q.id into v_qid from pairplay.game_questions q
   where q.game_id = v_room.game_id and q.is_active and q.question_type = v_kind
     and (q.couple_id is null or q.couple_id = v_room.couple_id)
     and (v_room.settings ->> 'category' is null or q.category = v_room.settings ->> 'category')
     and (v_room.settings ->> 'difficulty' is null or q.difficulty = v_room.settings ->> 'difficulty')
     and q.id not in (select question_id from pairplay.game_rounds where room_id = v_room.id and question_id is not null)
   order by (q.couple_id is not null) desc, random() limit 1;
  if v_qid is null then   -- everything used: allow repeats rather than dead-end
    select q.id into v_qid from pairplay.game_questions q
     where q.game_id = v_room.game_id and q.is_active and q.question_type = v_kind
       and (q.couple_id is null or q.couple_id = v_room.couple_id)
       and (v_room.settings ->> 'difficulty' is null or q.difficulty = v_room.settings ->> 'difficulty')
     order by random() limit 1;
  end if;
  if v_qid is null then raise exception 'no_questions'; end if;

  update pairplay.game_rounds set question_id = v_qid, status = 'active', started_at = now() where id = v_round.id;
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('status', 'picked', 'kind', v_kind);
end $$;

create or replace function pairplay.td_respond(p_round_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_round pairplay.game_rounds;
  v_room pairplay.game_rooms;
  v_q pairplay.game_questions;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_action not in ('completed', 'skipped') then raise exception 'invalid_action'; end if;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if not found then raise exception 'round_not_found'; end if;
  select * into v_room from pairplay.game_rooms where id = v_round.room_id for update;
  select * into v_round from pairplay.game_rounds where id = p_round_id;
  if v_room.status <> 'in_progress' then raise exception 'room_not_active'; end if;
  if not pairplay_private.controls_player(v_round.subject_player_id, v_uid) then raise exception 'not_your_turn'; end if;
  if v_round.status <> 'active' then return jsonb_build_object('status', 'noop'); end if;

  select * into v_q from pairplay.game_questions where id = v_round.question_id;
  if p_action = 'completed' and v_q.points > 0 then
    perform pairplay_private.award(v_room.id, v_round.subject_player_id, v_q.points, true);
  end if;
  update pairplay.game_rounds set status = 'revealed', revealed_at = now(), td_result = p_action where id = v_round.id;
  perform pairplay_private.touch_room(v_room.id);
  return jsonb_build_object('status', p_action);
end $$;

-- ---------------------------------------------------------------------
-- Read side
-- ---------------------------------------------------------------------
-- One authoritative snapshot of a room. Pre-reveal answers of other players
-- are never included; rounds that have not started yet are not exposed.
create or replace function pairplay.get_room_state(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_room pairplay.game_rooms;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not pairplay_private.is_room_participant(p_room_id, v_uid) then raise exception 'not_authorized'; end if;
  perform pairplay_private.expire_room_if_needed(p_room_id);
  select * into v_room from pairplay.game_rooms where id = p_room_id;
  if not found then raise exception 'not_authorized'; end if;

  return jsonb_build_object(
    'me', v_uid,
    'server_time', now(),
    'room', jsonb_build_object(
      'id', v_room.id, 'code', v_room.code, 'host_id', v_room.host_id, 'couple_id', v_room.couple_id,
      'mode', v_room.mode, 'status', v_room.status, 'settings', v_room.settings,
      'total_rounds', v_room.total_rounds, 'current_round', v_room.current_round,
      'expires_at', v_room.expires_at, 'started_at', v_room.started_at, 'completed_at', v_room.completed_at
    ),
    'game', (select jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title, 'engine', g.engine,
                                       'instructions', g.instructions, 'theme', g.theme, 'config', g.config)
               from pairplay.games g where g.id = v_room.game_id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', p.id, 'user_id', p.user_id, 'controller_id', p.controller_id, 'seat', p.seat,
                  'display_name', p.display_name, 'avatar_url', p.avatar_url,
                  'is_ready', p.is_ready, 'is_guest', p.is_guest) order by p.seat), '[]'::jsonb)
                  from pairplay.game_players p where p.room_id = v_room.id),
    'scores', (select coalesce(jsonb_agg(jsonb_build_object(
                  'player_id', s.player_id, 'points', s.points, 'correct_count', s.correct_count,
                  'rounds_played', s.rounds_played)), '[]'::jsonb)
                  from pairplay.game_scores s where s.room_id = v_room.id),
    'rounds', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'round_no', r.round_no, 'status', r.status,
        'subject_player_id', r.subject_player_id, 'deadline_at', r.deadline_at,
        'matched', r.matched, 'needs_judge', r.needs_judge, 'td_result', r.td_result,
        'question', case when q.id is null then null else jsonb_build_object(
            'id', q.id, 'prompt', q.prompt, 'type', q.question_type, 'category', q.category,
            'difficulty', q.difficulty, 'points', q.points, 'is_custom', q.couple_id is not null,
            'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'emoji', o.emoji, 'tag', o.tag)
                                                  order by o.position), '[]'::jsonb)
                          from pairplay.game_question_options o where o.question_id = q.id)) end,
        'answered', (select coalesce(jsonb_agg(a.player_id), '[]'::jsonb) from pairplay.game_answers a where a.round_id = r.id),
        'mine', (select coalesce(jsonb_agg(jsonb_build_object('player_id', a.player_id, 'option_id', a.option_id, 'answer_text', a.answer_text)), '[]'::jsonb)
                   from pairplay.game_answers a join pairplay.game_players gp on gp.id = a.player_id
                  where a.round_id = r.id and gp.controller_id = v_uid),
        'answers', case when pairplay_private.round_answers_visible(r.id) then
                   (select coalesce(jsonb_agg(jsonb_build_object(
                        'player_id', a.player_id, 'option_id', a.option_id, 'answer_text', a.answer_text,
                        'is_correct', a.is_correct, 'points', a.points)), '[]'::jsonb)
                      from pairplay.game_answers a where a.round_id = r.id)
                   else '[]'::jsonb end,
        'key', case when r.status = 'revealed' then
                   (select jsonb_build_object('correct_option_id', k.correct_option_id, 'correct_text', k.correct_text)
                      from pairplay.game_question_keys k where k.question_id = q.id)
               else null end
      ) order by r.round_no), '[]'::jsonb)
      from pairplay.game_rounds r left join pairplay.game_questions q on q.id = r.question_id
     where r.room_id = v_room.id and r.round_no <= v_room.current_round and r.status <> 'pending')
  );
end $$;

-- Active rooms of the caller (dashboard "current sessions").
create or replace function pairplay.my_active_rooms()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update pairplay.game_rooms r set status = 'expired'
   where r.status in ('waiting', 'in_progress') and r.expires_at < now()
     and pairplay_private.is_room_participant(r.id, auth.uid());
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', r.id, 'code', r.code, 'mode', r.mode, 'status', r.status,
            'current_round', r.current_round, 'total_rounds', r.total_rounds, 'created_at', r.created_at,
            'game', jsonb_build_object('slug', g.slug, 'title', g.title, 'theme', g.theme),
            'players', (select coalesce(jsonb_agg(p.display_name order by p.seat), '[]'::jsonb) from pairplay.game_players p where p.room_id = r.id)
          ) order by r.created_at desc), '[]'::jsonb)
          from pairplay.game_rooms r join pairplay.games g on g.id = r.game_id
         where r.status in ('waiting', 'in_progress') and pairplay_private.is_room_participant(r.id, auth.uid()));
end $$;

-- Completed games with final scores.
create or replace function pairplay.my_game_history(p_limit int default 12)
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return (select coalesce(jsonb_agg(t.x order by t.completed_at desc), '[]'::jsonb) from (
    select r.completed_at,
           jsonb_build_object('id', r.id, 'code', r.code, 'mode', r.mode, 'completed_at', r.completed_at,
             'game', jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title, 'theme', g.theme, 'engine', g.engine),
             'scores', (select coalesce(jsonb_agg(jsonb_build_object('player_id', p.id, 'display_name', p.display_name,
                          'points', coalesce(s.points, 0), 'mine', p.controller_id = auth.uid()) order by p.seat), '[]'::jsonb)
                          from pairplay.game_players p left join pairplay.game_scores s on s.player_id = p.id where p.room_id = r.id)) as x
      from pairplay.game_rooms r join pairplay.games g on g.id = r.game_id
     where r.status = 'completed' and pairplay_private.is_room_participant(r.id, auth.uid())
     order by r.completed_at desc limit greatest(least(coalesce(p_limit, 12), 50), 1)
  ) t);
end $$;

-- Couple scoreboard: friendly, optional competition.
create or replace function pairplay.get_couple_stats()
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'games_played', (select count(*) from pairplay.game_rooms r
                      where r.status = 'completed' and (r.couple_id = v_couple or r.host_id = v_uid)),
    'my_wins', (select count(*) from pairplay.game_rooms r
                  join pairplay.games g on g.id = r.game_id
                  join pairplay.game_players me on me.room_id = r.id and me.controller_id = v_uid and not me.is_guest
                  join pairplay.game_scores ms on ms.player_id = me.id
                 where r.status = 'completed' and g.engine in ('trivia', 'guess_subject', 'match_choice', 'compare_judge', 'truth_dare')
                   and ms.points > 0 and ms.points > coalesce((select max(os.points) from pairplay.game_scores os where os.room_id = r.id and os.player_id <> me.id), 0)),
    'partner_wins', (select count(*) from pairplay.game_rooms r
                  join pairplay.games g on g.id = r.game_id
                  join pairplay.game_players op on op.room_id = r.id and op.controller_id <> v_uid and not op.is_guest
                  join pairplay.game_scores os on os.player_id = op.id
                 where r.status = 'completed' and (r.couple_id = v_couple) and g.engine in ('trivia', 'guess_subject', 'match_choice', 'compare_judge', 'truth_dare')
                   and os.points > 0 and os.points > coalesce((select max(ms.points) from pairplay.game_scores ms where ms.room_id = r.id and ms.player_id <> op.id), 0)),
    'challenges_completed', (select count(*) from pairplay.challenge_completions c where c.couple_id = v_couple),
    'favorite_categories', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'icon', t.icon, 'count', t.n) order by t.n desc), '[]'::jsonb) from (
                              select c.name, c.icon, count(*) n from pairplay.game_rooms r
                                join pairplay.games g on g.id = r.game_id join pairplay.game_categories c on c.id = g.category_id
                               where r.status = 'completed' and (r.couple_id = v_couple or r.host_id = v_uid)
                               group by c.name, c.icon order by n desc limit 3) t),
    'personal_best', (select coalesce(jsonb_agg(jsonb_build_object('game', t.title, 'slug', t.slug, 'points', t.best) order by t.best desc), '[]'::jsonb) from (
                        select g.title, g.slug, max(s.points) best from pairplay.game_scores s
                          join pairplay.game_players p on p.id = s.player_id and p.controller_id = v_uid and not p.is_guest
                          join pairplay.game_rooms r on r.id = s.room_id and r.status = 'completed'
                          join pairplay.games g on g.id = r.game_id
                         where g.engine in ('trivia', 'guess_subject', 'match_choice', 'compare_judge', 'truth_dare')
                         group by g.title, g.slug having max(s.points) > 0 order by best desc limit 5) t)
  );
end $$;
