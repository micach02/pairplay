-- =====================================================================
-- PairPlay · Migration 9 · Partner-gated couple space + monthsary/anniversary challenges
--
-- 1. SECURITY: a couple that is still "pending" (invitation not accepted) is NOT a shared space.
--    * is_couple_member() now means an ACTIVE two-person couple. Every shared table
--      (love notes, memories, albums, events, daily answers, challenge completions, custom
--      content, storage) keeps using it, so they are locked until the partner accepts.
--    * is_couple_participant() (pending OR active) is used only for the couple / members /
--      invitation rows, so the inviter can still see their pending couple and share the code.
--    * The RPCs that write shared data refuse a pending couple with `partner_required`.
-- 2. Monthsary (monthly anniversary) support: helper + reminders.
-- 3. Challenge kinds "monthsary" and "anniversary": unlocked by the server within +/-3 days of the occasion.
-- Idempotent: safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Membership helpers
-- ---------------------------------------------------------------------
create or replace function pairplay.is_couple_participant(p_couple_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (
    select 1 from pairplay.couple_members m
    join pairplay.couples c on c.id = m.couple_id
    where m.couple_id = p_couple_id and m.user_id = auth.uid()
      and m.left_at is null and c.status in ('pending', 'active')
  )
$$;

-- STRICT: only an active couple (both partners present) is a shared space.
create or replace function pairplay.is_couple_member(p_couple_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (
    select 1 from pairplay.couple_members m
    join pairplay.couples c on c.id = m.couple_id
    where m.couple_id = p_couple_id and m.user_id = auth.uid()
      and m.left_at is null and c.status = 'active'
  )
$$;

create or replace function pairplay.current_active_couple_id()
returns uuid language sql stable security definer set search_path = pairplay as $$
  select m.couple_id from pairplay.couple_members m
  join pairplay.couples c on c.id = m.couple_id
  where m.user_id = auth.uid() and m.left_at is null and c.status = 'active'
  limit 1
$$;

grant execute on function pairplay.is_couple_participant(uuid), pairplay.is_couple_member(uuid), pairplay.current_active_couple_id() to authenticated;

-- The couple / members / invitation rows stay visible to a pending inviter.
drop policy if exists couples_select on pairplay.couples;
create policy couples_select on pairplay.couples for select to authenticated using (pairplay.is_couple_participant(id));
drop policy if exists couples_update on pairplay.couples;
create policy couples_update on pairplay.couples for update to authenticated
  using (pairplay.is_couple_participant(id)) with check (pairplay.is_couple_participant(id));
drop policy if exists couple_members_select on pairplay.couple_members;
create policy couple_members_select on pairplay.couple_members for select to authenticated using (pairplay.is_couple_participant(couple_id));
drop policy if exists couple_invitations_select on pairplay.couple_invitations;
create policy couple_invitations_select on pairplay.couple_invitations for select to authenticated using (pairplay.is_couple_participant(couple_id));

-- Presence / change notifications on the couple channel must also work while pending.
do $rt$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists pairplay_realtime_read on realtime.messages';
    execute 'drop policy if exists pairplay_realtime_write on realtime.messages';
    execute $p$create policy pairplay_realtime_read on realtime.messages for select to authenticated using (
      (realtime.topic() like 'room:%' and pairplay.is_room_player(pairplay.try_uuid(substr(realtime.topic(), 6))))
      or (realtime.topic() like 'couple:%' and pairplay.is_couple_participant(pairplay.try_uuid(substr(realtime.topic(), 8)))))$p$;
    execute $p$create policy pairplay_realtime_write on realtime.messages for insert to authenticated with check (
      (realtime.topic() like 'room:%' and pairplay.is_room_player(pairplay.try_uuid(substr(realtime.topic(), 6))))
      or (realtime.topic() like 'couple:%' and pairplay.is_couple_participant(pairplay.try_uuid(substr(realtime.topic(), 8)))))$p$;
  end if;
end $rt$;

-- ---------------------------------------------------------------------
-- Shared-space RPCs: refuse a pending couple
-- ---------------------------------------------------------------------
create or replace function pairplay.get_daily_state()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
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
  v_couple uuid := pairplay.current_active_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_qid uuid;
  v_text text := btrim(coalesce(p_answer, ''));
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception '%', case when pairplay.current_couple_id() is not null then 'partner_required' else 'not_in_couple' end; end if;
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
declare v_uid uuid := auth.uid(); v_couple uuid := pairplay.current_active_couple_id();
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

create or replace function pairplay.send_love_note(p_body text)
returns uuid language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception '%', case when pairplay.current_couple_id() is not null then 'partner_required' else 'not_in_couple' end; end if;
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

create or replace function pairplay.get_streak()
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay.current_active_couple_id();
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then
    return jsonb_build_object('current', 0, 'best', 0, 'total_days', 0, 'last_active', null, 'active_today', false);
  end if;
  return pairplay_private.compute_streak(v_couple);
end $$;

create or replace function pairplay.refresh_milestones()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare v_couple uuid := pairplay.current_active_couple_id();
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then return '[]'::jsonb; end if;
  perform pairplay_private.sync_milestones(v_couple);
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'description', description,
                                                       'icon', icon, 'achieved_at', achieved_at) order by achieved_at desc), '[]'::jsonb)
            from pairplay.relationship_milestones where couple_id = v_couple);
end $$;

create or replace function pairplay.mark_notes_read()
returns void language sql security definer set search_path = pairplay as $$
  update pairplay.love_notes set read_at = now()
   where couple_id = pairplay.current_active_couple_id() and sender_id <> auth.uid() and read_at is null;
$$;

-- ---------------------------------------------------------------------
-- 2. Occasions: nearest monthsary / anniversary to a given day
--    n = number of months since the anniversary date. Every 12th month is the ANNIVERSARY.
-- ---------------------------------------------------------------------
create or replace function pairplay_private.nearest_occasion(p_anniv date, p_today date)
returns table (kind text, occasion_date date, n int, days_away int)
language plpgsql immutable as $$
declare
  n0 int; best_n int; best_d date; i int; d date;
begin
  if p_anniv is null then return; end if;
  n0 := (extract(year from p_today)::int - extract(year from p_anniv)::int) * 12
        + extract(month from p_today)::int - extract(month from p_anniv)::int;
  for i in n0 - 1 .. n0 + 1 loop
    continue when i < 1;
    d := (p_anniv + make_interval(months => i))::date;           -- clamps to month end (Jan 31 -> Feb 28)
    if best_d is null or abs(d - p_today) < abs(best_d - p_today)
       or (abs(d - p_today) = abs(best_d - p_today) and d >= p_today) then
      best_d := d; best_n := i;
    end if;
  end loop;
  if best_d is null then                                          -- anniversary still in the future / <1 month ago
    best_n := 1; best_d := (p_anniv + interval '1 month')::date;
  end if;
  return query select case when best_n % 12 = 0 then 'anniversary' else 'monthsary' end,
                      best_d,
                      case when best_n % 12 = 0 then best_n / 12 else best_n end,
                      (best_d - p_today);
end $$;

-- ---------------------------------------------------------------------
-- 3. Monthsary + anniversary challenges
-- ---------------------------------------------------------------------
alter table pairplay.challenges drop constraint if exists challenges_kind_check;
alter table pairplay.challenges add constraint challenges_kind_check
  check (kind in ('daily', 'weekly', 'anytime', 'monthsary', 'anniversary'));

-- period keys: the OCCASION date is passed for monthsary/anniversary kinds
create or replace function pairplay_private.challenge_period_key(p_kind text, p_date date)
returns text language sql immutable as $$
  select case p_kind when 'daily' then p_date::text
                     when 'weekly' then to_char(p_date, 'IYYY"-W"IW')
                     when 'monthsary' then 'M' || to_char(p_date, 'YYYY-MM')
                     when 'anniversary' then 'A' || to_char(p_date, 'YYYY')
                     else 'once' end
$$;

create or replace function pairplay.get_challenges_state()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_dkey text := pairplay_private.challenge_period_key('daily', v_date);
  v_wkey text := pairplay_private.challenge_period_key('weekly', v_date);
  v_daily uuid; v_weekly uuid; v_n int;
  v_anniv date; v_occ record; v_occasion jsonb := null;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select c.anniversary into v_anniv from pairplay.couples c where c.id = v_couple;
  select * into v_occ from pairplay_private.nearest_occasion(v_anniv, v_date);
  if v_occ.kind is not null then
    v_occasion := jsonb_build_object('kind', v_occ.kind, 'date', v_occ.occasion_date, 'n', v_occ.n,
                                     'days_away', v_occ.days_away, 'active', abs(v_occ.days_away) <= 3);
  end if;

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
    'has_anniversary', v_anniv is not null,
    'occasion', v_occasion,
    'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'description', c.description, 'kind', c.kind, 'points', c.points,
        'is_custom', c.couple_id is not null,
        'locked', c.kind in ('monthsary', 'anniversary') and abs(coalesce(v_occ.days_away, 999)) > 3,
        'my_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id = v_uid
                            and cc.period_key = pairplay_private.challenge_period_key(c.kind, case when c.kind in ('monthsary', 'anniversary') then v_occ.occasion_date else v_date end)),
        'partner_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id <> v_uid
                            and cc.couple_id = v_couple and cc.period_key = pairplay_private.challenge_period_key(c.kind, case when c.kind in ('monthsary', 'anniversary') then v_occ.occasion_date else v_date end))
      ) order by c.kind, c.created_at), '[]'::jsonb)
        from pairplay.challenges c
       where c.is_active and (c.couple_id is null or c.couple_id = v_couple)
         and (c.kind in ('daily', 'weekly', 'anytime') or c.kind = v_occ.kind)),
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
  v_couple uuid := pairplay.current_active_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_c pairplay.challenges;
  v_occ record;
  v_key_date date := (now() at time zone 'utc')::date;
  v_rows int;
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then
    raise exception '%', case when pairplay.current_couple_id() is not null then 'partner_required' else 'not_in_couple' end;
  end if;
  select * into v_c from pairplay.challenges where id = p_challenge_id and is_active and (couple_id is null or couple_id = v_couple);
  if not found then raise exception 'challenge_not_found'; end if;

  if v_c.kind in ('monthsary', 'anniversary') then
    select * into v_occ from pairplay_private.nearest_occasion((select anniversary from pairplay.couples where id = v_couple), v_date);
    -- only while the matching occasion is today or within 3 days either side
    if v_occ.kind is distinct from v_c.kind or abs(v_occ.days_away) > 3 then raise exception 'not_in_season'; end if;
    v_key_date := v_occ.occasion_date;
  end if;

  insert into pairplay.challenge_completions (challenge_id, couple_id, user_id, period_key, note, points, completed_on)
  values (v_c.id, v_couple, v_uid, pairplay_private.challenge_period_key(v_c.kind, v_key_date),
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
-- Reminders: calendar events + anniversary + MONTHSARY / anniversary day
-- ---------------------------------------------------------------------
create or replace function pairplay.sync_reminders()
returns int language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
  v_today date := (now() at time zone 'utc')::date;
  e record;
  v_next date;
  v_count int := 0;
  v_anniv date;
  v_occ record;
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
  -- the monthsary / anniversary itself: remind from 3 days before through the day
  select c.anniversary into v_anniv from pairplay.couples c where c.id = v_couple;
  select * into v_occ from pairplay_private.nearest_occasion(v_anniv, v_today);
  if v_occ.kind is not null and v_occ.days_away between 0 and 3 then
    perform pairplay_private.notify(v_uid, 'event_reminder',
      case when v_occ.kind = 'anniversary' then 'Your ' || v_occ.n || '-year anniversary 🎉' else 'Your ' || v_occ.n || '-month monthsary 💞' end
        || case when v_occ.days_away = 0 then ' is today!' else ' is in ' || v_occ.days_away || ' day(s)' end,
      'Special ' || v_occ.kind || ' challenges are waiting for you two.', '/challenges',
      'occasion-' || v_occ.kind || '-' || v_occ.occasion_date::text || case when v_occ.days_away = 0 then '-today' else '' end);
    v_count := v_count + 1;
  end if;
  return v_count;
end $$;

-- ---- seed the special challenges (only the ones that do not exist yet)
insert into pairplay.challenges (title, description, kind, points)
select v.title, v.description, v.kind, v.points from (values
  ('monthsary', 'Write a monthsary love letter', 'Write a short letter about your favorite moment from this past month and share it.', 30),
  ('monthsary', 'Recreate your first month', 'Recreate something from your first month together: the first meal, the first song or the first call.', 35),
  ('monthsary', 'Plan a mini monthsary date', 'Plan a small, cozy date to celebrate the month (in person or over a video call).', 35),
  ('monthsary', 'Make a monthsary playlist', 'Each add 3 songs that remind you of this month and listen together.', 30),
  ('monthsary', 'Send a monthsary pasalubong', 'Send or hand over a small surprise gift to celebrate another month together.', 40),
  ('monthsary', 'Share three favorite moments', 'Each share your 3 favorite moments from this month and say why they mattered.', 30),
  ('anniversary', 'Write a letter to future us', 'Write a letter to open on your next anniversary: hopes, promises and inside jokes.', 50),
  ('anniversary', 'Recreate your first date', 'Recreate your first date as closely as you can, in person or over video.', 60),
  ('anniversary', 'Cook your first shared meal', 'Cook the first meal you shared, or your favorite dish from the past year.', 50),
  ('anniversary', 'Make a memory montage', 'Pick 12 photos, one for each month of the year, and make a little montage.', 55),
  ('anniversary', 'Plan next years bucket list', 'Write 5 things you want to do together in the coming year and pick the first one.', 50),
  ('anniversary', 'Renew your promises', 'Each say 3 promises for the year ahead, out loud, and thank each other for the last year.', 60)
) as v(kind, title, description, points)
where not exists (select 1 from pairplay.challenges c where c.title = v.title and c.couple_id is null);
