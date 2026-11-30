-- =====================================================================
-- PairPlay · Migration 16 · Daily question extras
--   * daily_responses.reaction: the emoji your partner gave to YOUR answer once you have both answered
--       (set only through react_daily_answer, which checks the reveal rule; clients cannot write the column)
--   * nudge_daily_answer(): "I'm waiting for your answer" reminder, once per 12 hours, only when you have answered
--     and your partner has not
--   * get_daily_state / get_daily_history also return category, the reactions, and (history) up to 365 days
-- Additive & idempotent. Existing answers are untouched.
-- =====================================================================

alter table pairplay.daily_responses add column if not exists reaction text;
alter table pairplay.daily_responses drop constraint if exists daily_responses_reaction_check;
alter table pairplay.daily_responses add constraint daily_responses_reaction_check
  check (reaction is null or char_length(reaction) between 1 and 8);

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
    'partner_answer', case when v_mine.id is not null then v_theirs.answer end,
    -- reactions only exist once both have answered
    'reaction_received', case when v_mine.id is not null and v_theirs.id is not null then v_mine.reaction end,
    'reaction_given', case when v_mine.id is not null and v_theirs.id is not null then v_theirs.reaction end
  );
end $$;

create or replace function pairplay.get_daily_history(p_limit int default 30)
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare v_uid uuid := auth.uid(); v_couple uuid := pairplay.current_active_couple_id();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x order by (x ->> 'date') desc), '[]'::jsonb) from (
    select jsonb_build_object(
             'date', m.question_date, 'question', q.question, 'category', q.category,
             'my_answer', m.answer, 'partner_answer', t.answer,
             'reaction_received', case when t.id is not null then m.reaction end,
             'reaction_given', t.reaction) as x
      from pairplay.daily_responses m
      join pairplay.daily_questions q on q.id = m.daily_question_id
      left join pairplay.daily_responses t on t.couple_id = m.couple_id and t.question_date = m.question_date and t.user_id <> m.user_id
     where m.couple_id = v_couple and m.user_id = v_uid
     order by m.question_date desc limit greatest(least(coalesce(p_limit, 30), 365), 1)
  ) s);
end $$;

-- React to your partner's answer (their row stores the reaction they received). Both must have answered that day.
create or replace function pairplay.react_daily_answer(p_emoji text, p_date date default null)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay_private.require_active_couple();
  v_date date := coalesce(p_date, (now() at time zone 'utc')::date);
  v_emoji text := nullif(btrim(coalesce(p_emoji, '')), '');
  v_other uuid;
  v_name text;
begin
  if v_emoji is not null and char_length(v_emoji) > 8 then raise exception 'invalid_reaction'; end if;
  if not exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id = v_uid and question_date = v_date)
     or not exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id <> v_uid and question_date = v_date) then
    raise exception 'not_revealed';
  end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'daily_react', 60, 60) then raise exception 'rate_limited'; end if;

  update pairplay.daily_responses set reaction = v_emoji
   where couple_id = v_couple and user_id <> v_uid and question_date = v_date
   returning user_id into v_other;

  if v_emoji is not null and v_other is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_other, 'daily_question', v_name || ' reacted ' || v_emoji || ' to your answer', null, '/daily',
                               'dailyreact-' || v_couple::text || '-' || v_date::text || '-' || v_uid::text);
  end if;
  return jsonb_build_object('ok', true, 'reaction', v_emoji);
end $$;

-- "I'm waiting for you": a gentle reminder, at most once every 12 hours
create or replace function pairplay.nudge_daily_answer()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay_private.require_active_couple();
  v_date date := (now() at time zone 'utc')::date;
  v_partner uuid;
  v_name text;
begin
  if not exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id = v_uid and question_date = v_date) then
    raise exception 'answer_first';
  end if;
  select user_id into v_partner from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1;
  if v_partner is null then raise exception 'partner_required'; end if;
  if exists (select 1 from pairplay.daily_responses where couple_id = v_couple and user_id = v_partner and question_date = v_date) then
    raise exception 'already_answered';
  end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'daily_nudge', 1, 43200) then raise exception 'already_nudged'; end if;

  select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
  perform pairplay_private.notify(v_partner, 'daily_question', v_name || ' is waiting for your answer 💬',
                             'Today''s question is ready. Answer to see what they said.', '/daily');
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function pairplay.react_daily_answer(text, date), pairplay.nudge_daily_answer() from public, anon;
grant execute on function pairplay.react_daily_answer(text, date), pairplay.nudge_daily_answer() to authenticated;
