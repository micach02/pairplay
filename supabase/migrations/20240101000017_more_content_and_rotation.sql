-- =====================================================================
-- PairPlay · Migration 17 · More daily questions and challenges, and a rotation that does not repeat early
--
--   Content (additive, skips anything already there):
--     * 376 new daily questions (the pool grows from 48 to 424: a full year with no repeat)
--     * new challenges: 10 anniversary, 25 anytime, 91 daily, 18 monthsary, 48 weekly
--
--   Rotation (replaces the old "hash of the date" pick, which could repeat within days):
--     * the daily question, the daily challenge and the weekly challenge go through their whole pool, one at a time,
--       before any of them comes round again; monthsary and anniversary challenges show six at a time, rotating
--     * once anyone has answered / completed today's pick it stays put, so adding or retiring content (like this
--       migration) can never swap a question or challenge under a couple who is already using it
--
--   The Challenges list now shows what is on today (today's daily, this week's weekly, this occasion's six) plus the
--   anytime ones and the couple's own, instead of every challenge in the pool, and complete_challenge only accepts
--   what is on show (so a bigger pool cannot be used to farm points). The state also reports the pool sizes.
--
-- Idempotent. No existing table, policy or grant changes.
-- =====================================================================

create index if not exists daily_responses_date_idx on pairplay.daily_responses (question_date);

-- ---------------------------------------------------------------------
-- 1. Daily question rotation
-- ---------------------------------------------------------------------
create or replace function pairplay_private.daily_question_id(p_date date)
returns uuid language plpgsql stable security definer set search_path = pairplay as $$
declare v_id uuid; v_n int;
begin
  -- an admin can pin a question to a date
  select id into v_id from pairplay.daily_questions where scheduled_for = p_date and is_active;
  if v_id is not null then return v_id; end if;

  -- once anyone has answered, that day's question is settled
  select r.daily_question_id into v_id
    from pairplay.daily_responses r
   where r.question_date = p_date
   group by r.daily_question_id
   order by count(*) desc, r.daily_question_id
   limit 1;
  if v_id is not null then return v_id; end if;

  -- otherwise walk the pool in a fixed, scrambled order: one a day, every question once before any repeats
  select count(*) into v_n from pairplay.daily_questions where is_active and scheduled_for is null;
  if v_n = 0 then return null; end if;
  select t.id into v_id from (
    select q.id, row_number() over (order by md5(q.id::text), q.id) - 1 as pos
      from pairplay.daily_questions q
     where q.is_active and q.scheduled_for is null
  ) t
  where t.pos = (p_date - date '1970-01-01') % v_n;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 2. Which challenges are on show for a couple
--      daily       1 a day         weekly       1 a week (Monday to Sunday)
--      monthsary   6 per month     anniversary  6 per year
--    The couple's own challenges are part of the pool. Anything the couple already completed in the period stays on
--    show, so a change to the pool in mid-period never hides or swaps it.
-- ---------------------------------------------------------------------
create or replace function pairplay_private.featured_challenge_ids(p_couple uuid, p_kind text, p_date date)
returns table (featured_id uuid)
language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
declare
  v_period bigint;
  v_take int;
  v_key text := pairplay_private.challenge_period_key(p_kind, p_date);
begin
  if p_kind = 'daily' then
    v_period := p_date - date '1970-01-01'; v_take := 1;
  elsif p_kind = 'weekly' then
    v_period := (p_date - date '1970-01-05') / 7; v_take := 1;                       -- 1970-01-05 was a Monday
  elsif p_kind = 'monthsary' then
    v_period := extract(year from p_date)::int * 12 + extract(month from p_date)::int; v_take := 6;
  elsif p_kind = 'anniversary' then
    v_period := extract(year from p_date)::int; v_take := 6;
  else
    return;
  end if;

  return query
  with pool as (
    select c.id,
           row_number() over (order by md5(c.id::text), c.id) - 1 as pos,
           count(*) over () as n
      from pairplay.challenges c
     where c.kind = p_kind and c.is_active and (c.couple_id is null or c.couple_id = p_couple)
  ),
  shown as (
    select p.id from pool p where ((p.pos - v_period * v_take) % p.n + p.n) % p.n < least(v_take, p.n)
  ),
  done as (
    select distinct cc.challenge_id as id
      from pairplay.challenge_completions cc
      join pairplay.challenges c on c.id = cc.challenge_id
     where cc.couple_id = p_couple and c.kind = p_kind and c.couple_id is null and cc.period_key = v_key
  )
  select s.id from shown s
   where p_kind in ('monthsary', 'anniversary') or not exists (select 1 from done)
  union
  select d.id from done d;
end $$;

-- ---------------------------------------------------------------------
-- 3. The challenges screen: what is on today, not the whole pool
-- ---------------------------------------------------------------------
create or replace function pairplay.get_challenges_state()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
  v_date date := (now() at time zone 'utc')::date;
  v_dkey text := pairplay_private.challenge_period_key('daily', v_date);
  v_wkey text := pairplay_private.challenge_period_key('weekly', v_date);
  v_daily uuid; v_weekly uuid;
  v_anniv date; v_occ record; v_occasion jsonb := null; v_special uuid[] := '{}';
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select c.anniversary into v_anniv from pairplay.couples c where c.id = v_couple;
  select * into v_occ from pairplay_private.nearest_occasion(v_anniv, v_date);
  if v_occ.kind is not null then
    v_occasion := jsonb_build_object('kind', v_occ.kind, 'date', v_occ.occasion_date, 'n', v_occ.n,
                                     'days_away', v_occ.days_away, 'active', abs(v_occ.days_away) <= 3);
    v_special := array(select f.featured_id from pairplay_private.featured_challenge_ids(v_couple, v_occ.kind, v_occ.occasion_date) f);
  end if;
  select f.featured_id into v_daily from pairplay_private.featured_challenge_ids(v_couple, 'daily', v_date) f limit 1;
  select f.featured_id into v_weekly from pairplay_private.featured_challenge_ids(v_couple, 'weekly', v_date) f limit 1;

  return jsonb_build_object(
    'daily_id', v_daily, 'weekly_id', v_weekly, 'daily_key', v_dkey, 'weekly_key', v_wkey,
    'has_anniversary', v_anniv is not null,
    'occasion', v_occasion,
    'pool', jsonb_build_object(
        'daily', (select count(*) from pairplay.challenges c where c.kind = 'daily' and c.is_active and (c.couple_id is null or c.couple_id = v_couple)),
        'weekly', (select count(*) from pairplay.challenges c where c.kind = 'weekly' and c.is_active and (c.couple_id is null or c.couple_id = v_couple))),
    'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'description', c.description, 'kind', c.kind, 'points', c.points,
        'is_custom', c.couple_id is not null,
        'locked', c.kind in ('monthsary', 'anniversary') and abs(coalesce(v_occ.days_away, 999)) > 3,
        'my_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id = v_uid
                            and cc.period_key = pairplay_private.challenge_period_key(c.kind, case when c.kind in ('monthsary', 'anniversary') then v_occ.occasion_date else v_date end)),
        'partner_done', exists (select 1 from pairplay.challenge_completions cc where cc.challenge_id = c.id and cc.user_id <> v_uid
                            and cc.couple_id = v_couple and cc.period_key = pairplay_private.challenge_period_key(c.kind, case when c.kind in ('monthsary', 'anniversary') then v_occ.occasion_date else v_date end))
      ) order by c.kind, c.created_at, c.title, c.id), '[]'::jsonb)
        from pairplay.challenges c
       where c.is_active and (c.couple_id is null or c.couple_id = v_couple)
         and (   (c.couple_id is not null and c.kind in ('daily', 'weekly', 'anytime'))      -- the couple's own
              or c.kind = 'anytime'
              or c.id = v_daily or c.id = v_weekly
              or c.id = any (v_special))),
    'history', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', cc.id, 'title', c.title, 'points', cc.points, 'completed_on', cc.completed_on, 'note', cc.note,
        'mine', cc.user_id = v_uid) order by cc.created_at desc), '[]'::jsonb)
        from (select * from pairplay.challenge_completions where couple_id = v_couple order by created_at desc limit 40) cc
        join pairplay.challenges c on c.id = cc.challenge_id),
    'total_points', (select coalesce(sum(points), 0) from pairplay.challenge_completions where couple_id = v_couple),
    'my_points', (select coalesce(sum(points), 0) from pairplay.challenge_completions where couple_id = v_couple and user_id = v_uid)
  );
end $$;

-- ---------------------------------------------------------------------
-- 4. Completing a challenge: only what is on show
--    (same function as migration 11, plus the two "not_featured" checks)
-- ---------------------------------------------------------------------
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

  -- daily and weekly challenges rotate: only today's / this week's pick can be completed (the couple's own are always open)
  if v_c.couple_id is null and v_c.kind in ('daily', 'weekly')
     and not exists (select 1 from pairplay_private.featured_challenge_ids(v_couple, v_c.kind, v_date) f where f.featured_id = v_c.id) then
    raise exception 'not_featured';
  end if;

  if v_c.kind in ('monthsary', 'anniversary') then
    select * into v_occ from pairplay_private.nearest_occasion((select anniversary from pairplay.couples where id = v_couple), v_date);
    -- only while the matching occasion is today or within 3 days either side
    if v_occ.kind is distinct from v_c.kind or abs(v_occ.days_away) > 3 then raise exception 'not_in_season'; end if;
    if v_c.couple_id is null
       and not exists (select 1 from pairplay_private.featured_challenge_ids(v_couple, v_c.kind, v_occ.occasion_date) f where f.featured_id = v_c.id) then
      raise exception 'not_featured';
    end if;
    v_key_date := v_occ.occasion_date;
  end if;

  insert into pairplay.challenge_completions (challenge_id, couple_id, user_id, period_key, note, points, completed_on)
  values (v_c.id, v_couple, v_uid, pairplay_private.challenge_period_key(v_c.kind, v_key_date),
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_c.points, v_date)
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
-- 5. New content
-- ---------------------------------------------------------------------
insert into pairplay.daily_questions (question, category)
select v.q, v.c
  from (values
  ('What is one thing you wish I understood better about you?', 'connection'),
  ('When do you feel closest to me?', 'connection'),
  ('What do you do when you miss me?', 'connection'),
  ('What is a small gesture from me that always lands?', 'connection'),
  ('What topic could you talk to me about for hours?', 'connection'),
  ('What is the best part of our daily routine?', 'connection'),
  ('How can I make your mornings a little easier?', 'connection'),
  ('What is something you have always been curious to ask me?', 'connection'),
  ('When was the last time you felt truly heard by me?', 'connection'),
  ('What part of your day do you most want to share with me?', 'connection'),
  ('What is something about me that still surprises you?', 'connection'),
  ('What does a good conversation with me feel like?', 'connection'),
  ('What is one habit of mine that you secretly find adorable?', 'connection'),
  ('How do you like to be comforted after a hard day?', 'connection'),
  ('What is the nicest message I have ever sent you?', 'connection'),
  ('What do you think we should talk about more often?', 'connection'),
  ('What is a question you wish people asked you more?', 'connection'),
  ('What is your favorite way for us to spend ten quiet minutes together?', 'connection'),
  ('How can you tell I am happy even when I do not say it?', 'connection'),
  ('What is one way I make ordinary days feel special?', 'connection'),
  ('What do you value most about how we handle disagreements?', 'connection'),
  ('What is something you noticed about me today?', 'connection'),
  ('Which of my habits do you hope I never change?', 'connection'),
  ('What does feeling safe with someone look like for you?', 'connection'),
  ('What is a word or phrase of mine that always makes you smile?', 'connection'),
  ('What do you want me to remember about you on your worst days?', 'connection'),
  ('How do you like to say sorry, and how do you like to be apologized to?', 'connection'),
  ('What is the most thoughtful thing I have done without being asked?', 'connection'),
  ('What do you think we are best at as a couple?', 'connection'),
  ('What is something you are proud of that you have not told many people?', 'connection'),
  ('What is one thing you do for me that I might not notice?', 'connection'),
  ('How do you feel when we are quiet together?', 'connection'),
  ('What is a topic you still find hard to bring up with me?', 'connection'),
  ('What is the most reassuring thing I could say to you right now?', 'connection'),
  ('How has talking with me changed the way you see something?', 'connection'),
  ('What is one thing you have learned about love from us?', 'connection'),
  ('What is the first thing you feel when you see my name on your screen?', 'connection'),
  ('Which of my moods are easiest for you to handle, and which are hardest?', 'connection'),
  ('Which three words describe how it feels to be with me?', 'connection'),
  ('What would you like us to check in about every week?', 'connection'),
  ('What does quality time really mean to you?', 'connection'),
  ('What is something we have never done together that you think we would enjoy?', 'connection'),
  ('How do you like to celebrate good news with me?', 'connection'),
  ('What comforts you most when I am far away or busy?', 'connection'),
  ('What is a boundary of yours that I should always respect?', 'connection'),
  ('What is something I say that makes you feel supported?', 'connection'),
  ('When do you feel most like yourself around me?', 'connection'),
  ('What do you wish we could do more spontaneously?', 'connection'),
  ('What is one thing about my day you wish I would describe in more detail?', 'connection'),
  ('What is a story from my childhood you would love to hear more about?', 'connection'),
  ('What is the first thing you remember noticing about me?', 'memory'),
  ('What was going through your mind on our first date or first long chat?', 'memory'),
  ('Which of our early messages do you remember most?', 'memory'),
  ('What was the moment you realized you liked me?', 'memory'),
  ('What is the funniest thing that has happened to us?', 'memory'),
  ('What is a trip or outing with me that you would happily repeat?', 'memory'),
  ('Which meal we shared do you still think about?', 'memory'),
  ('What was the first gift or gesture from me that touched you?', 'memory'),
  ('Which photo of us is your favorite, and what is the story behind it?', 'memory'),
  ('What song was stuck in your head when we first met?', 'memory'),
  ('What is a small moment with me that you replay in your mind?', 'memory'),
  ('When did you first feel that we were really a couple?', 'memory'),
  ('What is the most nervous you have ever felt around me?', 'memory'),
  ('What was our first inside joke?', 'memory'),
  ('Which hard moment did we get through that made us closer?', 'memory'),
  ('What is the sweetest thing I have said to you in person?', 'memory'),
  ('What do you remember about the first time we said how we really felt?', 'memory'),
  ('What was the weather like on a day with me that you will never forget?', 'memory'),
  ('What is something we used to do that you miss?', 'memory'),
  ('Which day with me would you put in a time capsule?', 'memory'),
  ('What is the best surprise you have ever gotten from me?', 'memory'),
  ('When did we last laugh so hard we could not stop?', 'memory'),
  ('What do you remember about the first time we met each other''s friends or family?', 'memory'),
  ('What is a place that now reminds you of me?', 'memory'),
  ('What was your first impression of my voice, my laugh or my smile?', 'memory'),
  ('What is the most memorable thing we have eaten together?', 'memory'),
  ('What did you imagine our relationship would be like when we started?', 'memory'),
  ('What is the bravest thing we have done together?', 'memory'),
  ('What was the best phone or video call we have ever had?', 'memory'),
  ('What is a tradition of ours that started by accident?', 'memory'),
  ('Which compliment from me do you still remember word for word?', 'memory'),
  ('What was the best day of last year, and was I part of it?', 'memory'),
  ('What moment from this year do you want us to remember forever?', 'memory'),
  ('If our story had a title, what would it be and why?', 'memory'),
  ('What is the most spontaneous thing we have done together?', 'memory'),
  ('What is a smell, song or taste that takes you straight back to a moment with me?', 'memory'),
  ('What is one thing that went right today?', 'gratitude'),
  ('Who made your day easier recently, and how?', 'gratitude'),
  ('What is something ordinary that you are thankful for this week?', 'gratitude'),
  ('What is a mistake you are glad you made?', 'gratitude'),
  ('What is one thing about your health or body that you are grateful for today?', 'gratitude'),
  ('What is a skill you have that you are thankful for?', 'gratitude'),
  ('What is something I do that you never want to take for granted?', 'gratitude'),
  ('Who believed in you when it mattered most?', 'gratitude'),
  ('What is a place that makes you feel grateful just by being there?', 'gratitude'),
  ('What small luxury are you grateful for?', 'gratitude'),
  ('What is something you are thankful for that costs nothing?', 'gratitude'),
  ('What lesson from a tough time are you grateful for now?', 'gratitude'),
  ('What did I do this week that you want to say thank you for?', 'gratitude'),
  ('What is the best thing you ate today?', 'gratitude'),
  ('What do you appreciate about the place where you live?', 'gratitude'),
  ('What recent act of kindness did you see or give?', 'gratitude'),
  ('What is a memory you are thankful to have?', 'gratitude'),
  ('What is something you are grateful that I taught you?', 'gratitude'),
  ('What is a piece of technology you are thankful for because it keeps us close?', 'gratitude'),
  ('What part of your daily routine are you glad you have?', 'gratitude'),
  ('Who in your life would you like to thank this week?', 'gratitude'),
  ('What is something you once wanted that you are now glad you did not get?', 'gratitude'),
  ('What is something beautiful you noticed today?', 'gratitude'),
  ('What are you grateful for about our friends or families?', 'gratitude'),
  ('What is something you are grateful for that you rarely say out loud?', 'gratitude'),
  ('What is a habit you want to build in the next 30 days?', 'growth'),
  ('What is something you were afraid of a year ago that feels smaller now?', 'growth'),
  ('What is one thing I could do to support a goal of yours?', 'growth'),
  ('What is a mistake that taught you the most?', 'growth'),
  ('What is a belief you have changed your mind about?', 'growth'),
  ('How do you recharge when you are drained?', 'growth'),
  ('What is one thing you would like to get better at as a partner?', 'growth'),
  ('What skill do you admire in someone else and want to learn?', 'growth'),
  ('What would you do with an extra free hour every day?', 'growth'),
  ('What is a goal you have been putting off, and what is the smallest first step?', 'growth'),
  ('What is the hardest thing you have done that you are proud of?', 'growth'),
  ('What do you want to be known for?', 'growth'),
  ('What advice would you give yourself five years ago?', 'growth'),
  ('What is something you want to forgive yourself for?', 'growth'),
  ('What is one thing you want to stop apologizing for?', 'growth'),
  ('What part of your routine would you change first?', 'growth'),
  ('What is a book, video or podcast that changed how you think?', 'growth'),
  ('What is one way you could become a better listener?', 'growth'),
  ('What did you learn about yourself this month?', 'growth'),
  ('What is something you want to say no to more often?', 'growth'),
  ('What makes you feel confident?', 'growth'),
  ('What is a way we could grow together this year?', 'growth'),
  ('How do you handle stress, and how can I help?', 'growth'),
  ('What is your biggest strength in a relationship?', 'growth'),
  ('What is one thing you are still learning how to ask for?', 'growth'),
  ('What is something you want to try even if you might fail?', 'growth'),
  ('What would you like to finish before the year ends?', 'growth'),
  ('What do you need more of in your life right now?', 'growth'),
  ('What do you need less of in your life right now?', 'growth'),
  ('How do you like to receive feedback?', 'growth'),
  ('What fear holds you back a little?', 'growth'),
  ('What is something you taught yourself?', 'growth'),
  ('What does success look like to you in two years?', 'growth'),
  ('What quality of mine has helped you grow?', 'growth'),
  ('What is one small risk you took recently?', 'growth'),
  ('What is weighing on you that you have not said out loud?', 'support'),
  ('What would help you feel more rested this week?', 'support'),
  ('How can I help you on a busy day?', 'support'),
  ('What is something you need to hear right now?', 'support'),
  ('What is something you wish I would ask about more often?', 'support'),
  ('When you are overwhelmed, do you want advice, comfort or space?', 'support'),
  ('What is one thing on your to-do list that I could take off your plate?', 'support'),
  ('What is a worry you have been carrying alone?', 'support'),
  ('What do you do to calm down when you feel anxious?', 'support'),
  ('What is a good sign that you need a break?', 'support'),
  ('What would make this week feel lighter?', 'support'),
  ('What is something you need to forgive or let go of?', 'support'),
  ('What is the kindest thing you could do for yourself today?', 'support'),
  ('How can I best show up for you when you are sad?', 'support'),
  ('What helps you most when you cannot sleep?', 'support'),
  ('What is the most helpful thing a friend has said to you in a hard time?', 'support'),
  ('What is a comfort ritual you love, like tea, a blanket or a playlist?', 'support'),
  ('How do you want me to celebrate your wins?', 'support'),
  ('What is a kind thing you would love to hear from me at the end of a long day?', 'support'),
  ('What small thing always cheers you up?', 'support'),
  ('What is a boundary you are working on right now?', 'support'),
  ('How can we support each other better during stressful weeks?', 'support'),
  ('What does real rest look like for you?', 'support'),
  ('What has been hard lately that you are proud of handling?', 'support'),
  ('What do you need from me when your energy is low?', 'support'),
  ('If we were a pair of cartoon characters, who would we be?', 'fun'),
  ('Which superpower would each of us pick for a day?', 'fun'),
  ('What would our reality show be called?', 'fun'),
  ('What is the weirdest food combination you secretly love?', 'fun'),
  ('If we swapped lives for a day, what would you do first?', 'fun'),
  ('Which fictional couple are we most like?', 'fun'),
  ('What is the silliest thing you believed as a child?', 'fun'),
  ('Who would you invite to dinner, living or not, besides me?', 'fun'),
  ('What song would be the soundtrack of our week?', 'fun'),
  ('What would you name a pet we adopted together?', 'fun'),
  ('If we opened a small business together, what would it be?', 'fun'),
  ('What is your most useless talent?', 'fun'),
  ('Which emoji best describes your mood right now?', 'fun'),
  ('What would you do if you won the lottery tomorrow?', 'fun'),
  ('What is the funniest thing you saw this week?', 'fun'),
  ('If we were a food pairing, what would we be?', 'fun'),
  ('What would your perfect pajama day include?', 'fun'),
  ('Which movie can you quote from start to finish?', 'fun'),
  ('If our relationship were a board game, which one would it be?', 'fun'),
  ('What is a trend you secretly like?', 'fun'),
  ('What would be the title of your autobiography?', 'fun'),
  ('Which three things would we bring to a deserted island together?', 'fun'),
  ('What would a perfect rainy day look like for us?', 'fun'),
  ('What is a harmless guilty pleasure you have?', 'fun'),
  ('What new nickname would you give me, and why?', 'fun'),
  ('What is the most embarrassing song on your playlist?', 'fun'),
  ('What is the best joke you know?', 'fun'),
  ('If you could instantly master one instrument, which would it be?', 'fun'),
  ('Which of us would survive longer in a zombie movie, and why?', 'fun'),
  ('What is the most fun way to spend a small treat budget together?', 'fun'),
  ('What game were you unbeatable at as a kid?', 'fun'),
  ('What is your go-to karaoke song when you want to impress?', 'fun'),
  ('What would your dream tree house or secret hideout look like?', 'fun'),
  ('If we could instantly speak a new language, which would we pick?', 'fun'),
  ('What hobby would you try if you had no fear of looking silly?', 'fun'),
  ('What would our couple costume be at a party?', 'fun'),
  ('Would you rather time travel to the past or the future, and where would you land?', 'fun'),
  ('What is the weirdest dream you remember recently?', 'fun'),
  ('If you were an ice cream flavor, which would you be?', 'fun'),
  ('What meme or video always makes you laugh?', 'fun'),
  ('What would your signature dance move be?', 'fun'),
  ('What is the funniest misunderstanding we have had?', 'fun'),
  ('What would you do on a perfect day off with zero plans?', 'fun'),
  ('If we started a podcast, what would it be about?', 'fun'),
  ('Which animal best matches my personality?', 'fun'),
  ('Where do you picture us in five years?', 'future'),
  ('What does a perfect ordinary day in our future look like?', 'future'),
  ('What is a place you want us to visit together before next year ends?', 'future'),
  ('What is a goal we could work on together this month?', 'future'),
  ('What do you want our home to feel like someday?', 'future'),
  ('What tradition would you like us to start this year?', 'future'),
  ('What big thing do you hope we will celebrate together?', 'future'),
  ('What would you like us to learn together?', 'future'),
  ('How would you like us to spend our next anniversary?', 'future'),
  ('What is one thing you hope never changes between us?', 'future'),
  ('What is something you would love for us to build or create together?', 'future'),
  ('What would your dream weekend getaway look like?', 'future'),
  ('Which city would you like to live in for a year with me?', 'future'),
  ('How would you like us to handle money as a team?', 'future'),
  ('What is the next milestone you are looking forward to?', 'future'),
  ('What do you hope to be doing ten years from now?', 'future'),
  ('What kind of friends do you hope we have around us in the future?', 'future'),
  ('What dream job or project do you hope to try someday?', 'future'),
  ('What is the first thing you want to do when we have a whole free day together?', 'future'),
  ('What do you want our future holidays to look like?', 'future'),
  ('What are three things on your life bucket list that I might not know about?', 'future'),
  ('What would you like us to do more of next year?', 'future'),
  ('What do you think we will laugh about in ten years?', 'future'),
  ('What would you say to the future us?', 'future'),
  ('What kind of travelers do you hope we become?', 'future'),
  ('How do you imagine our mornings together in the future?', 'future'),
  ('What dream do you want to make real this year?', 'future'),
  ('What do you hope our families will be like together?', 'future'),
  ('What would our dream celebration look like, big or small?', 'future'),
  ('Which skill should we both have by next year?', 'future'),
  ('What are you most excited about for the coming month?', 'future'),
  ('What is something you do not want to postpone any longer?', 'future'),
  ('What would the perfect small town to settle in someday be like?', 'future'),
  ('What small habit could make our future better?', 'future'),
  ('Which place from a photo or movie do you wish to see in real life?', 'future'),
  ('What promise would you like us to make each other for the year ahead?', 'future'),
  ('If we could build a tiny cabin anywhere, where would it be?', 'future'),
  ('Which adventure would be the highlight of our year?', 'future'),
  ('What pet or plant would you like us to take care of together someday?', 'future'),
  ('What would you like our future Sunday routine to be?', 'future'),
  ('What is the most romantic thing you have ever seen or done?', 'romance'),
  ('What is your idea of a perfect date night with me?', 'romance'),
  ('Which song would you pick for our first dance?', 'romance'),
  ('Which small romantic gesture do you love most?', 'romance'),
  ('What flirty message would you love to get from me?', 'romance'),
  ('What does a love letter from me need to say to make you smile?', 'romance'),
  ('When did you last think "I am so lucky to have you"?', 'romance'),
  ('What is your favorite way for us to say goodnight?', 'romance'),
  ('What would a surprise date planned by me look like?', 'romance'),
  ('Which movie would be perfect for a cozy night in with me?', 'romance'),
  ('What is your favorite thing to hear me say?', 'romance'),
  ('What would you love to do with me under the stars?', 'romance'),
  ('Where would be the most romantic place for an evening together?', 'romance'),
  ('How do you like to be greeted when we see each other after time apart?', 'romance'),
  ('Which gesture of affection from me do you love most, like a hug or holding hands?', 'romance'),
  ('What is a sweet name you like me to call you?', 'romance'),
  ('What would you put in a care package for me?', 'romance'),
  ('What do you love about the way I look at you?', 'romance'),
  ('If I wrote you a poem, what should it be about?', 'romance'),
  ('What scent, song or place makes you think of me?', 'romance'),
  ('Which romantic movie scene would you love to recreate with me?', 'romance'),
  ('Which love song fits our relationship best, and which lyric?', 'romance'),
  ('What would our perfect slow evening together include?', 'romance'),
  ('What is one thing I do that makes your heart skip?', 'romance'),
  ('Which romantic trip would you love to plan with me?', 'romance'),
  ('What is the most thoughtful date I could plan on a tiny budget?', 'romance'),
  ('What compliment would you love to give me but have not yet?', 'romance'),
  ('What do you daydream about when you think of us?', 'romance'),
  ('How can we keep the spark alive even on busy weeks?', 'romance'),
  ('What is something sweet I could do for you tomorrow?', 'romance'),
  ('What does a good life mean to you?', 'values'),
  ('What is the most important lesson your parents taught you?', 'values'),
  ('How do you feel about saving, spending and splurging?', 'values'),
  ('What do you value more, stability or adventure, and why?', 'values'),
  ('What does loyalty look like in everyday life?', 'values'),
  ('What is a principle you will not compromise on?', 'values'),
  ('How important is faith, spirituality or quiet reflection in your life?', 'values'),
  ('What does a healthy balance of work and rest look like for you?', 'values'),
  ('How do you like to give back or help other people?', 'values'),
  ('What does honesty mean to you in a relationship?', 'values'),
  ('How much alone time do you need to feel balanced?', 'values'),
  ('What does independence mean to you inside a relationship?', 'values'),
  ('What cause or topic do you care deeply about?', 'values'),
  ('How do you think we should share chores and responsibilities?', 'values'),
  ('How do you approach making big decisions?', 'values'),
  ('How do you feel about surprises versus plans?', 'values'),
  ('What does being on time mean to you?', 'values'),
  ('What is one way you like to take care of your health?', 'values'),
  ('What is a family expectation you feel, and how do you want to handle it?', 'values'),
  ('What kind of home life are you drawn to: busy and social, or calm and private?', 'values'),
  ('What is your view on forgiving and starting over?', 'values'),
  ('What does a respectful disagreement look like to you?', 'values'),
  ('How do you feel about trying new things once you are comfortable?', 'values'),
  ('What rule for our relationship would you find helpful?', 'values'),
  ('What do you think makes a relationship last?', 'values'),
  ('What is the most spontaneous thing you have ever done?', 'adventure'),
  ('What hike, road trip or day trip should we take?', 'adventure'),
  ('Which street food or local snack should we hunt down together?', 'adventure'),
  ('What sport or outdoor activity do you want to try with me?', 'adventure'),
  ('If we could take a spontaneous trip this weekend, where would we go?', 'adventure'),
  ('What is the best view you have ever seen?', 'adventure'),
  ('What festival or event would you love to attend with me?', 'adventure'),
  ('What local place near you should I know about?', 'adventure'),
  ('What is the farthest you have ever traveled, and was it worth it?', 'adventure'),
  ('What scary thing would you do if I held your hand?', 'adventure'),
  ('Which famous landmark would you most want to see in person?', 'adventure'),
  ('What tiny adventure could we have today, even from a distance?', 'adventure'),
  ('What is the best way to spend a rainy-day adventure with me?', 'adventure'),
  ('What wild date idea have we never tried?', 'adventure'),
  ('How do you feel about camping, glamping or a cozy hotel?', 'adventure'),
  ('What is the best part of a Filipino family reunion for you?', 'pinoy'),
  ('Which Christmas tradition, like Simbang Gabi or Noche Buena, do you love most?', 'pinoy'),
  ('What is your family''s go-to dish for celebrations?', 'pinoy'),
  ('What comfort food from your childhood do you still crave?', 'pinoy'),
  ('What did your family do on weekends when you were a kid?', 'pinoy'),
  ('Which childhood street game do you miss, like tumbang preso or patintero?', 'pinoy'),
  ('What is the funniest thing a tita or tito has ever said to you?', 'pinoy'),
  ('What is your favorite merienda, and who would you share it with?', 'pinoy'),
  ('What rainy-day Filipino meal feels like a hug to you?', 'pinoy'),
  ('Which beach or island do you dream of visiting with me next?', 'pinoy'),
  ('What school memory, like flag ceremony or recess snacks, makes you laugh?', 'pinoy'),
  ('Which song from your family''s videoke list must we sing together?', 'pinoy'),
  ('What do you love about how Filipino families take care of each other?', 'pinoy'),
  ('Do you have a family nickname, and how did you get it?', 'pinoy'),
  ('Which relative would you most like me to meet, and why?', 'pinoy'),
  ('What does bayanihan, neighbors helping each other, look like where you grew up?', 'pinoy'),
  ('What is the best pasalubong you have ever received?', 'pinoy'),
  ('Which local fruit do you love, like mango, santol or lanzones?', 'pinoy'),
  ('What is the best Sunday family lunch you remember?', 'pinoy'),
  ('Which Filipino movie or song makes you emotional?', 'pinoy'),
  ('How did your family celebrate birthdays when you were little?', 'pinoy'),
  ('How do you like your halo-halo, and who is your ideal halo-halo date?', 'pinoy'),
  ('What small town or barrio do you love, and what makes it special?', 'pinoy'),
  ('What phrase did your lola or lolo always say that stuck with you?', 'pinoy'),
  ('What is your favorite fiesta food, and which plate would you fill first?', 'pinoy'),
  ('How do you like to cool down in the Philippine summer heat?', 'pinoy'),
  ('Which street food would you love us to try together?', 'pinoy'),
  ('Which Filipino dessert, like leche flan, bibingka or turon, would you share with me?', 'pinoy'),
  ('What does your family do when someone is coming home from far away?', 'pinoy'),
  ('How does your family show love: through food, words, gifts or helping out?', 'pinoy'),
  ('What would you like to bring from your hometown to our home someday?', 'pinoy'),
  ('What typhoon, brownout or blackout story turned into a good memory?', 'pinoy'),
  ('What is your best jeepney, tricycle or bus ride story?', 'pinoy'),
  ('What is your favorite thing to buy at the palengke or market?', 'pinoy'),
  ('What do you love about weekends at the beach or river with family?', 'pinoy'),
  ('Which Filipino habit do you hope we keep forever, like sharing food or respecting elders?', 'pinoy'),
  ('What is your most memorable karaoke moment at a party or fiesta?', 'pinoy'),
  ('What does home-cooked rice and ulam mean to you?', 'pinoy'),
  ('Is there an old family superstition that you still half believe?', 'pinoy'),
  ('How do you like to treat yourself on payday?', 'pinoy'),
  ('Which road trip route in the Philippines would you love to drive with me?', 'pinoy'),
  ('How do relatives usually react when they find out you are in a relationship?', 'pinoy'),
  ('What would your barkada, or close friends, say about us?', 'pinoy'),
  ('How do you like to celebrate a small win with me?', 'pinoy'),
  ('What would be on the menu of our dream Noche Buena?', 'pinoy'),
  ('What Filipino superstition about love or luck do you find funny?', 'pinoy'),
  ('What do you like most about the Philippine rainy season?', 'pinoy'),
  ('What is the best thing about coming home to your hometown after being away?', 'pinoy'),
  ('Which Visayan place have you always wanted to explore, like Bohol, Siquijor, Samar, Camiguin, Iloilo or Dumaguete?', 'pinoy'),
  ('What would we be like on a barkada trip to the Visayas?', 'pinoy')
  ) as v(q, c)
 where not exists (select 1 from pairplay.daily_questions d where lower(d.question) = lower(v.q));

insert into pairplay.challenges (kind, title, description, points)
select v.k, v.t, v.d, v.p
  from (values
  ('daily', 'Good-morning voice note', 'Record a short good-morning voice note for them to wake up to, or send it at their bedtime.', 5),
  ('daily', 'Ten undivided minutes', 'Call or sit together for ten minutes with phones on silent and nothing else going on.', 10),
  ('daily', 'Your day in emojis', 'Tell the story of your day using only emojis and let your partner guess what happened.', 5),
  ('daily', 'Quick doodle', 'Draw a quick doodle of the two of you, or of something that made you think of them, and send a photo.', 5),
  ('daily', 'Photo of your view', 'Send a photo of what you are looking at right now and describe how the moment feels.', 5),
  ('daily', 'Name a habit you love', 'Notice a small habit of theirs and tell them exactly why it makes you smile.', 5),
  ('daily', 'Guess the song', 'Hum or play a few seconds of a song and let them guess it. Then swap.', 5),
  ('daily', 'Goodnight wish', 'Send a goodnight message with one wish for their dreams or their tomorrow.', 5),
  ('daily', 'Ask a what-if', 'Ask a fun "what if" question and share your own answer too.', 5),
  ('daily', 'Praise their effort', 'Praise something they worked hard on lately, even if it was small.', 5),
  ('daily', 'Share a quote or lyric', 'Send a quote or lyric that reminds you of them and say why.', 5),
  ('daily', 'Midday check-in', 'Send a midday message asking how they are really doing, then listen to the answer.', 5),
  ('daily', 'Three good things', 'Each share three good things that happened today, big or small.', 10),
  ('daily', 'Teach me something', 'Teach your partner a new word, phrase or fun fact from your day and have them use it.', 5),
  ('daily', 'Weather and mood report', 'Send a weather and mood report from your corner of the world in the funniest way you can.', 5),
  ('daily', 'Recipe wish', 'Send a recipe or snack idea you would love to make together.', 5),
  ('daily', 'Tiny gift idea', 'Tell them a small gift you would give them if you could, and why it fits them.', 5),
  ('daily', 'Walk and talk', 'Take a walk while on a call or text, and show each other what you see along the way.', 10),
  ('daily', 'Dream dinner order', 'Pick a dinner you would order together tonight and send the menu or a screenshot.', 5),
  ('daily', 'Unposed selfie swap', 'Swap a fresh, unposed selfie and tell them one thing you love about their smile.', 5),
  ('daily', 'Show your corner', 'Show your desk, corner or workspace and introduce the objects on it.', 5),
  ('daily', 'Quick game round', 'Play a quick round of a game together: a PairPlay game, a word game or tic-tac-toe.', 10),
  ('daily', 'Old photo of them', 'Dig up a favorite photo of your partner and tell them what you felt in that moment.', 5),
  ('daily', 'Say it in their love language', 'Tell them something loving the way they like best: words, time, gifts, help or touch.', 10),
  ('daily', 'Ask for a favorite', 'Ask for a favorite song, snack or place and use it somehow today.', 5),
  ('daily', 'Silly voice message', 'Send a voice message in a silly voice, character or accent.', 5),
  ('daily', 'Rate your day', 'Rate your day out of ten and say why, then ask for theirs.', 5),
  ('daily', 'Two-minute breather', 'Do a two-minute breathing or stretch break together, on a call or at the same time.', 5),
  ('daily', 'Five tiny things', 'Write a short list of five tiny things you adore about them and send it.', 5),
  ('daily', 'Plan one thing', 'Plan one small thing to look forward to this week and tell them about it.', 5),
  ('daily', 'Cheer on a goal', 'Ask about a goal they have and cheer them on with one concrete way you can help.', 5),
  ('daily', 'Reply with a memory', 'Reply to their last message with a memory it reminds you of.', 5),
  ('daily', 'Snack swap', 'Show each other what you are snacking on and rate it.', 5),
  ('daily', 'Funniest thing today', 'Share the funniest thing you saw or heard today.', 5),
  ('daily', 'Note about the future', 'Write a short note about something you cannot wait to do with them.', 10),
  ('daily', 'Three deeper questions', 'Ask them three questions that go deeper than "how was your day".', 10),
  ('daily', 'Kind words about their people', 'Say something kind about someone important to them, like a friend or a relative.', 5),
  ('daily', 'Three songs for tonight', 'Pick three songs for tonight, send them, and listen at the same time.', 5),
  ('daily', 'Water and rest reminder', 'Remind each other to drink water, stretch or rest, and do it together.', 5),
  ('daily', 'Unexpected text', 'Send an unexpected message at a time they do not expect it, just because.', 5),
  ('daily', 'Favorite thing about us talking', 'Tell them your favorite thing about talking with them and why.', 5),
  ('daily', 'Two truths and a lie', 'Play two truths and a lie using facts from your childhood.', 10),
  ('daily', 'Mini photo story', 'Send three photos from today that tell a tiny story, with captions.', 10),
  ('daily', 'Finish my sentence', 'Start a sentence like "I felt happiest today when..." and have them finish it first, then you.', 5),
  ('daily', 'Meal together', 'Eat a meal together over a video call, or send photos of your plates.', 10),
  ('daily', 'Something you noticed', 'Tell them one thing you noticed about them today that others might miss.', 5),
  ('daily', 'Share something you learned', 'Share something interesting you learned today and ask what they think.', 5),
  ('daily', 'One small favor', 'Do one small chore or errand for them, or order them something they need.', 10),
  ('daily', 'Follow up', 'Ask about something they told you last week and follow up on how it turned out.', 5),
  ('daily', 'Handwritten note', 'Write a short handwritten note, photograph it and send it, or hide a real one for them to find.', 10),
  ('daily', 'Your current top three', 'Share your top three songs, snacks or shows right now and ask for theirs.', 5),
  ('daily', 'Something in their favorite color', 'Send a photo of something in their favorite color and tell them it made you think of them.', 5),
  ('daily', 'Morning routine swap', 'Describe your morning routine in detail and ask about theirs.', 5),
  ('daily', 'Tiny poem', 'Write a tiny three-line poem about them and send it.', 5),
  ('daily', 'Brand-new nickname', 'Invent a brand-new playful nickname for them and explain it.', 5),
  ('daily', 'Try something they love', 'Watch or listen to something they love and tell them your honest reaction.', 5),
  ('daily', 'Story of the day', 'Tell the funniest story from your day in as much detail as you can.', 5),
  ('daily', 'Draw each other', 'Each draw the other from memory in two minutes and compare the results.', 10),
  ('daily', 'Make something small', 'Make a small dish or drink today and show it off, even if it is just a fancy sandwich.', 10),
  ('daily', 'Three smiles', 'Send three things that made you smile today.', 5),
  ('daily', 'Tiny dare', 'Dare them to do something harmless and silly, like singing one line out loud.', 5),
  ('daily', 'One-minute dance', 'Dance for one minute to a song you both like and send a clip, or do it on a call.', 5),
  ('daily', 'Wish them luck', 'Wish them luck for something coming up, with a specific kind word.', 5),
  ('daily', 'A ritual for our calls', 'Suggest a small ritual for your calls, like a toast, a song or a shared nickname.', 5),
  ('daily', 'Pocket compliment', 'Give a compliment they can keep in their pocket all day.', 5),
  ('daily', 'Childhood food memory', 'Tell them about a food from your childhood and what it reminds you of.', 5),
  ('daily', 'Same-minute pause', 'Pick a minute today when you both pause, look at the sky, and send what you see.', 5),
  ('daily', 'Ask them to teach you', 'Ask them to teach you something small they are good at.', 5),
  ('daily', 'Pep talk', 'Give them a short pep talk for whatever they are facing this week.', 10),
  ('daily', 'Sky photo', 'Send a photo of the sky today and say what it makes you think of.', 5),
  ('daily', 'Thanks for your patience', 'Thank them for their patience in a specific moment recently.', 5),
  ('daily', 'Pick their snack', 'Choose a snack for them to try today and ask for the verdict.', 5),
  ('daily', 'Add to the bucket list', 'Add one new thing to your shared bucket list and tell them why.', 5),
  ('daily', 'I am proud of you', 'Tell them one thing you are proud of them for, and why it matters.', 5),
  ('daily', 'Dream talk', 'Ask about their dream from last night, or share one of yours.', 5),
  ('daily', 'Mini quiz', 'Write three quiz questions about yourself and see how many they get right.', 10),
  ('daily', 'Celebrate a small win', 'Celebrate something small, like a finished task or a good meal, with a toast or an emoji parade.', 5),
  ('daily', 'Tidy together', 'Tidy one small corner or folder at the same time while chatting.', 10),
  ('daily', 'Screenshot that reminded me of you', 'Send a screenshot of something on your phone that made you think of them.', 5),
  ('daily', 'Introduce a housemate', 'Introduce a pet, plant or object from your home as if it were a person.', 5),
  ('daily', 'What do you need today', 'Ask "What do you need from me today?" and do your best to deliver.', 10),
  ('daily', 'Reread and reply', 'Reread an old conversation and send back your favorite line.', 5),
  ('daily', 'Start a countdown', 'Make a countdown to the next time you will see each other, or to something you look forward to.', 5),
  ('daily', 'Love their voice', 'Tell them what you love about their voice, their laugh or the way they talk.', 5),
  ('daily', 'One thing I learned', 'Share one thing you learned this week and how it connects to the two of you.', 5),
  ('daily', 'A flower for no reason', 'Send a photo of a flower, a plant or something pretty with a note, no occasion needed.', 5),
  ('daily', 'Same snack, taste test', 'Both get the same snack or drink today and have a taste test on a call.', 10),
  ('daily', 'Plan a small surprise', 'Plan a small surprise for this week and share only a hint.', 10),
  ('daily', 'Tiny bedtime story', 'Tell them a very short bedtime story starring the two of you.', 5),
  ('daily', 'Silly certificate', 'Make a silly certificate, like "Best Listener of the Week", and send it.', 10),
  ('daily', 'Tell them why today', 'Tell them one reason you are glad you have them in your life today.', 5),
  ('weekly', 'Bucket list session', 'Spend thirty minutes adding to your bucket list and pick one thing to do first.', 20),
  ('weekly', 'Documentary night', 'Watch a documentary together and talk about the most surprising fact you learned.', 20),
  ('weekly', 'Photo walk', 'Each take a walk and photograph five interesting things, then share your favorites.', 20),
  ('weekly', 'Five new phrases', 'Learn five phrases in a new language together and use them in your chats.', 25),
  ('weekly', 'Dessert at the same time', 'Make the same dessert at the same time and compare the results.', 25),
  ('weekly', 'Game night', 'Play a board, card or online game for at least thirty minutes.', 20),
  ('weekly', 'Write real letters', 'Write each other a real letter or a long email this week and send it.', 30),
  ('weekly', 'Playlist swap', 'Each make a ten-song playlist for the other and listen to each other''s.', 20),
  ('weekly', 'Virtual museum visit', 'Visit a museum or landmark online together and pick a favorite piece.', 20),
  ('weekly', 'Stay-in spa night', 'Do a mini spa night together with face masks, tea and calm music.', 20),
  ('weekly', 'Dream trip itinerary', 'Build a three-day itinerary for a dream trip with food stops, and rank your top picks.', 25),
  ('weekly', 'Budget date', 'Plan a date under a set budget and do it this week.', 20),
  ('weekly', 'Workout together', 'Do the same workout, walk or stretch routine together, in person or on a call.', 25),
  ('weekly', 'Gratitude lists', 'Each write seven things you are grateful for this week and trade lists.', 15),
  ('weekly', 'Lip sync battle', 'Hold a lip sync battle with three songs each and vote on the winner.', 20),
  ('weekly', 'Picnic for two', 'Have a picnic, indoors or out, with a shared menu you picked together.', 25),
  ('weekly', 'Learn a short dance', 'Learn a short dance routine from a video and perform it for each other.', 25),
  ('weekly', 'Home cafe', 'Make your best coffee, tea or milk tea and serve it to each other, in person or on screen.', 20),
  ('weekly', 'Mystery ingredients', 'Each pick three ingredients for the other and cook something with them.', 25),
  ('weekly', 'Relationship scavenger hunt', 'Each find five photos or objects that tell a story about your relationship and share the stories.', 20),
  ('weekly', 'Ten deep questions', 'Take turns asking ten deep questions and answer them honestly.', 20),
  ('weekly', 'Compliment marathon', 'Trade ten compliments each, all different and specific.', 15),
  ('weekly', 'Mini vlog', 'Record a short video tour of your week and send it.', 25),
  ('weekly', 'One kind thing for someone else', 'Do one kind thing together for someone else, like donating, cooking for a neighbor or helping a friend.', 30),
  ('weekly', 'Declutter date', 'Tidy a space together and share before and after photos.', 20),
  ('weekly', 'Study buddy hour', 'Spend an hour working or studying together on a call, with a short break to catch up.', 15),
  ('weekly', 'Photo album page', 'Make a small digital album page of your favorite photos this month and add captions.', 25),
  ('weekly', 'Sunset date', 'Watch the sunset at the same time and share the highlights of your week.', 20),
  ('weekly', 'New cuisine night', 'Try a cuisine neither of you has cooked or eaten much and rate it.', 25),
  ('weekly', 'Dream home sketch', 'Each describe or sketch your dream home, then combine the best ideas.', 20),
  ('weekly', 'Plan the month', 'Plan the next month together: dates, calls and things to look forward to.', 20),
  ('weekly', 'Handmade gift', 'Make a small handmade gift for each other, like a card, a bracelet or a drawing.', 30),
  ('weekly', 'Relationship quiz', 'Write ten questions about your relationship and quiz each other.', 20),
  ('weekly', 'Good-morning streak', 'Send a good-morning message with a photo or voice note every day this week.', 25),
  ('weekly', 'Read together', 'Read the same chapter or article and discuss your favorite part.', 20),
  ('weekly', 'Hometown tour', 'Give each other a tour of a neighborhood or hometown spot, live or with photos and stories.', 25),
  ('weekly', 'Rose, thorn and bud', 'Each share a rose (a highlight), a thorn (a challenge) and a bud (something to look forward to).', 15),
  ('weekly', 'Watch a live event', 'Watch a concert, a sports game or a livestream together and react live.', 20),
  ('weekly', 'Outfit swap', 'Pick an outfit for each other from what you each already own.', 15),
  ('weekly', 'Comfort food swap', 'Each cook the other''s favorite comfort food and share the result.', 25),
  ('weekly', 'Silly photo contest', 'Take your best silly photo of the week and vote on a winner.', 15),
  ('weekly', 'Vision board', 'Make a small vision board for the year ahead and compare them.', 25),
  ('weekly', 'Mini tournament', 'Run a mini tournament of three games and crown a champion.', 25),
  ('weekly', 'Share your hobby', 'Introduce a hobby of yours in a ten-minute demo.', 20),
  ('weekly', 'Cozy corner', 'Make a cozy corner with blankets, lights and snacks and spend an hour in it.', 15),
  ('weekly', 'Recreate a favorite photo', 'Recreate a photo from your early days together as closely as you can.', 25),
  ('weekly', 'Early-to-bed challenge', 'Both go to bed on time for three nights and compare how you feel.', 20),
  ('weekly', 'Say yes day', 'Each pick a plan and agree to say yes to the other''s without complaining.', 25),
  ('anytime', 'Make a couple scrapbook', 'Collect photos, tickets and notes in a scrapbook or a digital album.', 30),
  ('anytime', 'Plan your next meetup', 'Pick dates and a place for your next meetup and put it on the calendar.', 25),
  ('anytime', 'Write your love story', 'Write the story of how you met in a page or two and read it to each other.', 35),
  ('anytime', 'Make a time capsule', 'Gather notes, photos and predictions to open in a year.', 35),
  ('anytime', 'Learn a song together', 'Learn a short song and perform it for each other.', 30),
  ('anytime', 'Take a compatibility quiz', 'Take a fun compatibility quiz and compare your results.', 15),
  ('anytime', 'Invent a secret handshake', 'Invent a secret handshake or signal that only you two know.', 15),
  ('anytime', 'Start a shared recipe book', 'Start a shared recipe book with five meals you both love.', 30),
  ('anytime', 'Take a class together', 'Take a short online class or workshop together.', 40),
  ('anytime', 'Plant something', 'Plant a seed or buy a plant each and watch them grow together.', 30),
  ('anytime', 'Map of your memories', 'Mark the places that matter in your story on a map and tell the stories behind them.', 30),
  ('anytime', 'Ten small promises', 'Write ten small promises to each other and keep them somewhere visible.', 30),
  ('anytime', 'Train for a goal', 'Set a fitness goal such as a 5K and train for it together.', 35),
  ('anytime', 'A date for every season', 'Plan one date idea for each season of the year.', 30),
  ('anytime', 'Dream trip budget', 'Research prices for a dream trip and make a realistic savings plan.', 25),
  ('anytime', 'Record your voices', 'Record a voice message for each other to keep forever.', 20),
  ('anytime', 'Pick a word for the year', 'Choose one word that will guide your year together.', 20),
  ('anytime', 'Make something with your hands', 'Build, craft or paint something together and keep it.', 30),
  ('anytime', 'Revisit a place from your story', 'Go back to a place from your early dates and take a new photo there.', 35),
  ('anytime', 'Build a watch list', 'Build a watch list of ten movies to see together.', 20),
  ('anytime', 'Volunteer together', 'Volunteer for a cause for one afternoon, in person or online.', 40),
  ('anytime', 'Write your own promise', 'Write a personal promise to your partner and read it out loud.', 35),
  ('anytime', 'Three-course dinner', 'Plan and cook a three-course dinner together.', 40),
  ('anytime', 'Invent a tradition', 'Invent a tradition for your relationship and do it for the first time.', 25),
  ('anytime', 'Themed photo shoot', 'Take a themed photo shoot with props or outfits.', 30),
  ('monthsary', 'Monthsary toast', 'Raise a glass of anything, even water, and make a toast to the month you had.', 25),
  ('monthsary', 'Month in five photos', 'Choose your five favorite photos from this month and tell the stories behind them.', 30),
  ('monthsary', 'Message to your past self', 'Tell your partner what you would say to yourself on the first day of this month, and why.', 30),
  ('monthsary', 'Ten thank-yous', 'Write down ten things from this month you want to thank them for.', 30),
  ('monthsary', 'An object for the month', 'Each find an object that stands for this month and explain why.', 30),
  ('monthsary', 'Rate the month', 'Rate the month out of ten and each share one high point and one thing to improve.', 25),
  ('monthsary', 'Monthsary dinner menu', 'Plan a monthsary dinner menu together, then cook it or order it.', 35),
  ('monthsary', 'Two wishes for next month', 'Each share two wishes for the coming month.', 25),
  ('monthsary', 'Hide a monthsary note', 'Hide a monthsary note somewhere they will find it, or schedule a message for later.', 30),
  ('monthsary', 'Monthsary quiz', 'Write five questions about this past month and quiz each other.', 30),
  ('monthsary', 'A tiny monthsary gift', 'Give a small monthsary gift, even a handwritten coupon or a favorite snack.', 35),
  ('monthsary', 'A slow dance', 'Put on a song and slow dance, in person or each in your own room on a call.', 30),
  ('monthsary', 'Month highlight reel', 'Make a thirty-second video or slideshow of this month.', 35),
  ('monthsary', 'Give the month a title', 'Give this month a title, like a movie or a book chapter, and explain why.', 25),
  ('monthsary', 'One small promise', 'Make one small promise for the next month and tell them how you will keep it.', 30),
  ('monthsary', 'Surprise monthsary call', 'Call them at an unexpected time just to say happy monthsary.', 25),
  ('monthsary', 'Love more than a month ago', 'Tell them one thing you love more now than you did a month ago.', 30),
  ('monthsary', 'Dress up for the day', 'Dress up a little, even at home, and have a mini date to mark the day.', 30),
  ('anniversary', 'Year in review', 'Go through the year month by month and share your favorite moment from each.', 55),
  ('anniversary', 'A letter of thanks', 'Write a letter thanking them for what they taught you this year.', 50),
  ('anniversary', 'Then and now photos', 'Find your earliest photo together and compare it with a new one.', 50),
  ('anniversary', 'Start a yearly tradition', 'Create a yearly anniversary tradition and do the first one today.', 50),
  ('anniversary', 'Playlist of your year', 'Add one song for each season of your year and listen to it together.', 50),
  ('anniversary', 'Plan next year''s anniversary', 'Plan a trip or a day out for next year''s anniversary.', 55),
  ('anniversary', 'Memory jar', 'Fill a jar with notes about moments from the year and read them together.', 50),
  ('anniversary', 'Photo book of the year', 'Put together a photo book or album of the year.', 60),
  ('anniversary', 'Gratitude dinner', 'Have a dinner where you each share ten things you are grateful for about the year.', 55),
  ('anniversary', 'Dream big for the year ahead', 'Each write three big dreams for the next year and choose one to make real together.', 50)
  ) as v(k, t, d, p)
 where not exists (select 1 from pairplay.challenges c where c.couple_id is null and c.kind = v.k and lower(c.title) = lower(v.t));
