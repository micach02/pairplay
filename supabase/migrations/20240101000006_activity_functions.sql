-- =====================================================================
-- PairPlay · Migration 6 · Couple-activity RPCs
-- daily questions, challenges, love notes, streak, milestones, reminders
-- All "days" are UTC days so both partners always share the same day.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Daily question
-- ---------------------------------------------------------------------
create or replace function pairplay_private.daily_question_id(p_date date)
returns uuid language plpgsql stable security definer set search_path = pairplay as $$
declare v_id uuid; v_n int;
begin
  select id into v_id from pairplay.daily_questions where scheduled_for = p_date and is_active;
  if v_id is not null then return v_id; end if;
  select count(*) into v_n from pairplay.daily_questions where is_active and scheduled_for is null;
  if v_n = 0 then return null; end if;
  select id into v_id from (
    select id, row_number() over (order by created_at, id) rn
      from pairplay.daily_questions where is_active and scheduled_for is null
  ) t where rn = (abs(hashtext(p_date::text)) % v_n) + 1;
  return v_id;
end $$;

create or replace function pairplay.get_daily_state()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_qid uuid;
  v_mine pairplay.daily_responses;
  v_theirs pairplay.daily_responses;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_qid := pairplay_private.daily_question_id(v_date);
  if v_qid is null then return jsonb_build_object('date', v_date, 'question', null); end if;
  if v_couple is not null then
    select * into v_mine from pairplay.daily_responses where couple_id = v_couple and user_id = v_uid and question_date = v_date;
    select * into v_theirs from pairplay.daily_responses where couple_id = v_couple and user_id <> v_uid and question_date = v_date;
  end if;
  return jsonb_build_object(
    'date', v_date,
    'question', (select jsonb_build_object('id', q.id, 'question', q.question, 'category', q.category)
                   from pairplay.daily_questions q where q.id = v_qid),
    'my_answer', v_mine.answer,
    'partner_answered', v_theirs.id is not null,
    -- the partner's answer is only released once the caller has answered too
    'partner_answer', case when v_mine.id is not null then v_theirs.answer end
  );
end $$;

create or replace function pairplay.submit_daily_response(p_answer text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_qid uuid;
  v_text text := btrim(coalesce(p_answer, ''));
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception 'not_in_couple'; end if;
  if char_length(v_text) < 1 or char_length(v_text) > 1000 then raise exception 'invalid_answer'; end if;
  v_qid := pairplay_private.daily_question_id(v_date);
  if v_qid is null then raise exception 'no_daily_question'; end if;

  select user_id into v_partner from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1;
  -- Once the partner has answered (and the pair is revealed) answers are final.
  if exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id = v_uid and question_date = v_date)
     and exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id <> v_uid and question_date = v_date) then
    raise exception 'already_revealed';
  end if;

  insert into pairplay.daily_responses (daily_question_id, couple_id, user_id, question_date, answer)
  values (v_qid, v_couple, v_uid, v_date, v_text)
  on conflict (couple_id, user_id, question_date) do update set answer = excluded.answer, daily_question_id = excluded.daily_question_id;

  if v_partner is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_partner, 'daily_question', v_name || ' answered today''s question',
                               'Answer yours to see theirs 💬', '/daily', 'daily-' || v_couple::text || '-' || v_date::text || '-' || v_uid::text);
  end if;
  perform pairplay_private.sync_milestones(v_couple);
  return pairplay.get_daily_state();
end $$;

create or replace function pairplay.get_daily_history(p_limit int default 30)
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare v_uid uuid := auth.uid(); v_couple uuid := pairplay.current_couple_id();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x order by (x ->> 'date') desc), '[]'::jsonb) from (
    select jsonb_build_object(
             'date', m.question_date, 'question', q.question,
             'my_answer', m.answer, 'partner_answer', t.answer) as x
      from pairplay.daily_responses m
      join pairplay.daily_questions q on q.id = m.daily_question_id
      left join pairplay.daily_responses t on t.couple_id = m.couple_id and t.question_date = m.question_date and t.user_id <> m.user_id
     where m.couple_id = v_couple and m.user_id = v_uid
     order by m.question_date desc limit greatest(least(coalesce(p_limit, 30), 100), 1)
  ) s);
end $$;

-- ---------------------------------------------------------------------
-- Challenges
-- ---------------------------------------------------------------------
create or replace function pairplay_private.challenge_period_key(p_kind text, p_date date)
returns text language sql immutable as $$
  select case p_kind when 'daily' then p_date::text
                     when 'weekly' then to_char(p_date, 'IYYY"-W"IW')
                     else 'once' end
$$;

create or replace function pairplay.get_challenges_state()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_dkey text := pairplay_private.challenge_period_key('daily', v_date);
  v_wkey text := pairplay_private.challenge_period_key('weekly', v_date);
  v_daily uuid; v_weekly uuid; v_n int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select count(*) into v_n from pairplay.challenges c where c.kind = 'daily' and c.is_active and (c.couple_id is null or c.couple_id = v_couple);
  if v_n > 0 then
    select id into v_daily from (select c.id, row_number() over (order by c.created_at, c.id) rn from pairplay.challenges c
      where c.kind = 'daily' and c.is_active and (c.couple_id is null or c.couple_id = v_couple)) t
     where rn = (abs(hashtext(v_dkey)) % v_n) + 1;
  end if;
  select count(*) into v_n from pairplay.challenges c where c.kind = 'weekly' and c.is_active and (c.couple_id is null or c.couple_id = v_couple);
  if v_n > 0 then
    select id into v_weekly from (select c.id, row_number() over (order by c.created_at, c.id) rn from pairplay.challenges c
      where c.kind = 'weekly' and c.is_active and (c.couple_id is null or c.couple_id = v_couple)) t
     where rn = (abs(hashtext(v_wkey)) % v_n) + 1;
  end if;

  return jsonb_build_object(
    'daily_id', v_daily, 'weekly_id', v_weekly, 'daily_key', v_dkey, 'weekly_key', v_wkey,
    'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'description', c.description, 'kind', c.kind, 'points', c.points,
        'is_custom', c.couple_id is not null,
        'my_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id = v_uid
                            and cc.period_key = pairplay_private.challenge_period_key(c.kind, v_date)),
        'partner_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id <> v_uid
                            and cc.couple_id = v_couple and cc.period_key = pairplay_private.challenge_period_key(c.kind, v_date))
      ) order by c.kind, c.created_at), '[]'::jsonb)
        from pairplay.challenges c where c.is_active and (c.couple_id is null or c.couple_id = v_couple)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', cc.id, 'title', c.title, 'points', cc.points, 'completed_on', cc.completed_on, 'note', cc.note,
        'mine', cc.user_id = v_uid) order by cc.created_at desc), '[]'::jsonb)
        from (select * from pairplay.challenge_completions where couple_id = v_couple order by created_at desc limit 40) cc
        join pairplay.challenges c on c.id = cc.challenge_id),
    'total_points', (select coalesce(sum(points), 0) from pairplay.challenge_completions where couple_id = v_couple),
    'my_points', (select coalesce(sum(points), 0) from pairplay.challenge_completions where couple_id = v_couple and user_id = v_uid)
  );
end $$;

create or replace function pairplay.complete_challenge(p_challenge_id uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_c pairplay.challenges;
  v_rows int;
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception 'not_in_couple'; end if;
  select * into v_c from pairplay.challenges where id = p_challenge_id and is_active and (couple_id is null or couple_id = v_couple);
  if not found then raise exception 'challenge_not_found'; end if;
  insert into pairplay.challenge_completions (challenge_id, couple_id, user_id, period_key, note, points, completed_on)
  values (v_c.id, v_couple, v_uid, pairplay_private.challenge_period_key(v_c.kind, v_date),
          nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_c.points, v_date)
  on conflict (challenge_id, user_id, period_key) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('status', 'already_done'); end if;

  select user_id into v_partner from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1;
  if v_partner is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_partner, 'challenge', v_name || ' completed a challenge ✨', v_c.title, '/challenges');
  end if;
  perform pairplay_private.sync_milestones(v_couple);
  return jsonb_build_object('status', 'completed', 'points', v_c.points);
end $$;

-- ---------------------------------------------------------------------
-- Love notes
-- ---------------------------------------------------------------------
create or replace function pairplay.send_love_note(p_body text)
returns uuid language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception 'not_in_couple'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 1000 then raise exception 'invalid_note'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'send_note', 30, 60) then raise exception 'rate_limited'; end if;
  insert into pairplay.love_notes (couple_id, sender_id, body) values (v_couple, v_uid, v_body) returning id into v_id;
  select user_id into v_partner from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1;
  if v_partner is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_partner, 'love_note', 'New love note from ' || v_name || ' 💌', null, '/notes',
                               'note-' || v_couple::text || '-' || floor(extract(epoch from now()) / 300)::text);
  end if;
  return v_id;
end $$;

create or replace function pairplay.mark_notes_read()
returns void language sql security definer set search_path = pairplay as $$
  update pairplay.love_notes set read_at = now()
   where couple_id = pairplay.current_couple_id() and sender_id <> auth.uid() and read_at is null;
$$;

create or replace function pairplay.toggle_note_favorite(p_note_id uuid)
returns boolean language plpgsql security definer set search_path = pairplay as $$
declare v boolean;
begin
  update pairplay.love_notes set is_favorite = not is_favorite
   where id = p_note_id and pairplay.is_couple_member(couple_id) returning is_favorite into v;
  if v is null then raise exception 'not_authorized'; end if;
  return v;
end $$;

create or replace function pairplay.set_note_reaction(p_note_id uuid, p_emoji text)
returns void language plpgsql security definer set search_path = pairplay as $$
declare v_uid uuid := auth.uid();
begin
  if p_emoji is not null and char_length(p_emoji) > 8 then raise exception 'invalid_reaction'; end if;
  update pairplay.love_notes
     set reactions = case when p_emoji is null or p_emoji = '' then reactions - v_uid::text
                          else reactions || jsonb_build_object(v_uid::text, p_emoji) end
   where id = p_note_id and pairplay.is_couple_member(couple_id);
  if not found then raise exception 'not_authorized'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Streak (gentle: one missed day never breaks it) + milestones
-- ---------------------------------------------------------------------
create or replace function pairplay_private.activity_dates(p_couple uuid)
returns table (d date) language sql stable security definer set search_path = pairplay as $$
  select question_date from pairplay.daily_responses where couple_id = p_couple
  union select completed_on from pairplay.challenge_completions where couple_id = p_couple
  union select (completed_at at time zone 'utc')::date from pairplay.game_rooms
         where couple_id = p_couple and status = 'completed' and completed_at is not null
$$;

create or replace function pairplay_private.compute_streak(p_couple uuid)
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  r record;
  v_prev date := null;
  v_cur int := 0; v_best int := 0; v_run int := 0; v_total int := 0;
  v_last date := null;
  v_dates date[];
  i int;
begin
  select coalesce(array_agg(d order by d), '{}') into v_dates from pairplay_private.activity_dates(p_couple);
  v_total := coalesce(array_length(v_dates, 1), 0);
  if v_total = 0 then
    return jsonb_build_object('current', 0, 'best', 0, 'total_days', 0, 'last_active', null, 'active_today', false);
  end if;
  v_last := v_dates[v_total];
  -- best run: chain days whose gaps are at most ONE missed day
  for i in 1 .. v_total loop
    if i = 1 or v_dates[i] - v_dates[i - 1] <= 2 then v_run := v_run + 1; else v_run := 1; end if;
    v_best := greatest(v_best, v_run);
  end loop;
  -- current run: still alive if the last activity was within one missed day of today
  if v_today - v_last <= 2 then
    v_cur := 1;
    for i in reverse (v_total - 1) .. 1 loop
      exit when v_dates[i + 1] - v_dates[i] > 2;
      v_cur := v_cur + 1;
    end loop;
  end if;
  return jsonb_build_object('current', v_cur, 'best', v_best, 'total_days', v_total,
                            'last_active', v_last, 'active_today', v_last = v_today);
end $$;

create or replace function pairplay.get_streak()
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay.current_couple_id();
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then
    return jsonb_build_object('current', 0, 'best', 0, 'total_days', 0, 'last_active', null, 'active_today', false);
  end if;
  return pairplay_private.compute_streak(v_couple);
end $$;

create or replace function pairplay_private.award_milestone(p_couple uuid, p_kind text, p_title text, p_desc text, p_icon text)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_rows int; u record;
begin
  insert into pairplay.relationship_milestones (couple_id, kind, title, description, icon)
  values (p_couple, p_kind, p_title, p_desc, p_icon) on conflict (couple_id, kind) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    for u in select user_id from pairplay.couple_members where couple_id = p_couple and left_at is null loop
      perform pairplay_private.notify(u.user_id, 'milestone', 'New badge: ' || p_title || ' ' || coalesce(p_icon, '🏅'), p_desc, '/dashboard',
                                 'badge-' || p_kind || '-' || p_couple::text);
    end loop;
  end if;
end $$;

create or replace function pairplay_private.sync_milestones(p_couple uuid)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_games int; v_ch int; v_daily int; v_notes int; v_mem int; v_streak jsonb; v_best int;
begin
  select count(*) into v_games from pairplay.game_rooms where couple_id = p_couple and status = 'completed';
  select count(*) into v_ch from pairplay.challenge_completions where couple_id = p_couple;
  select count(*) into v_daily from pairplay.daily_responses where couple_id = p_couple;
  select count(*) into v_notes from pairplay.love_notes where couple_id = p_couple;
  select count(*) into v_mem from pairplay.memories where couple_id = p_couple;
  v_streak := pairplay_private.compute_streak(p_couple);
  v_best := (v_streak ->> 'best')::int;

  if v_games >= 1  then perform pairplay_private.award_milestone(p_couple, 'games_1',  'First Game Night', 'You finished your first game together.', '🎮'); end if;
  if v_games >= 10 then perform pairplay_private.award_milestone(p_couple, 'games_10', 'Playful Pair', '10 games completed together.', '🎲'); end if;
  if v_games >= 50 then perform pairplay_private.award_milestone(p_couple, 'games_50', 'Game Night Legends', '50 games completed together.', '🏆'); end if;
  if v_ch >= 1  then perform pairplay_private.award_milestone(p_couple, 'challenges_1',  'Challenge Accepted', 'Completed your first couple challenge.', '✨'); end if;
  if v_ch >= 10 then perform pairplay_private.award_milestone(p_couple, 'challenges_10', 'Challenge Duo', '10 challenges completed.', '💪'); end if;
  if v_ch >= 25 then perform pairplay_private.award_milestone(p_couple, 'challenges_25', 'Unstoppable Together', '25 challenges completed.', '🚀'); end if;
  if v_daily >= 7  then perform pairplay_private.award_milestone(p_couple, 'daily_7',  'Curious Hearts', '7 daily questions answered.', '💬'); end if;
  if v_daily >= 30 then perform pairplay_private.award_milestone(p_couple, 'daily_30', 'Open Book', '30 daily questions answered.', '📖'); end if;
  if v_best >= 3   then perform pairplay_private.award_milestone(p_couple, 'streak_3',   '3-Day Spark', 'Three days of connection in a row.', '🔥'); end if;
  if v_best >= 7   then perform pairplay_private.award_milestone(p_couple, 'streak_7',   'One Week Strong', 'A whole week of connection.', '🌟'); end if;
  if v_best >= 14  then perform pairplay_private.award_milestone(p_couple, 'streak_14',  'Fortnight of Love', 'Two weeks of connection.', '💞'); end if;
  if v_best >= 30  then perform pairplay_private.award_milestone(p_couple, 'streak_30',  'Monthly Magic', 'A full month of connection.', '🌙'); end if;
  if v_best >= 100 then perform pairplay_private.award_milestone(p_couple, 'streak_100', 'Centurions of Love', '100 days of connection.', '👑'); end if;
  if v_notes >= 10 then perform pairplay_private.award_milestone(p_couple, 'notes_10', 'Love Letters', '10 love notes shared.', '💌'); end if;
  if v_mem >= 1    then perform pairplay_private.award_milestone(p_couple, 'memories_1', 'Memory Keepers', 'Saved your first memory.', '📸'); end if;
end $$;

create or replace function pairplay.refresh_milestones()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay.current_couple_id();
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then return '[]'::jsonb; end if;
  perform pairplay_private.sync_milestones(v_couple);
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'description', description,
                                                       'icon', icon, 'achieved_at', achieved_at) order by achieved_at desc), '[]'::jsonb)
            from pairplay.relationship_milestones where couple_id = v_couple);
end $$;

-- ---------------------------------------------------------------------
-- Calendar reminders (no cron needed: generated lazily, de-duplicated)
-- ---------------------------------------------------------------------
create or replace function pairplay_private.next_occurrence(p_date date, p_repeats boolean, p_today date)
returns date language plpgsql immutable as $$
declare n int; cand date;
begin
  if not p_repeats or p_date >= p_today then return p_date; end if;
  n := extract(year from p_today)::int - extract(year from p_date)::int;
  cand := (p_date + n * interval '1 year')::date;
  if cand < p_today then cand := (p_date + (n + 1) * interval '1 year')::date; end if;
  return cand;
end $$;

create or replace function pairplay.sync_reminders()
returns int language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_today date := (now() at time zone 'utc')::date;
  e record;
  v_next date;
  v_count int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then return 0; end if;
  for e in
    select id::text as id, title, event_date, repeats_yearly, reminder_days_before from pairplay.couple_events where couple_id = v_couple
    union all
    select 'anniversary', 'Your anniversary 💍', anniversary, true, 7 from pairplay.couples where id = v_couple and anniversary is not null
  loop
    v_next := pairplay_private.next_occurrence(e.event_date, e.repeats_yearly, v_today);
    if v_next >= v_today and v_next - v_today <= e.reminder_days_before then
      perform pairplay_private.notify(v_uid, 'event_reminder',
        case when v_next = v_today then e.title || ' is today! 🎉' else e.title || ' is in ' || (v_next - v_today) || ' day(s)' end,
        null, '/calendar', 'event-' || e.id || '-' || v_next::text || case when v_next = v_today then '-today' else '' end);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;
