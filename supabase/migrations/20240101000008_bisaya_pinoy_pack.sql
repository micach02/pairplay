-- =====================================================================
-- PairPlay · Migration 8 · Bisaya/Pinoy pack (Visayan culture, in English) + adults-only "Init" games
-- Additive & idempotent: safe to run on a database that already has migrations 1-7.
--   * game_questions.hint  (optional short tip, e.g. explains a local term like "kamayan")
--   * 2 categories, 11 games (7 Bisaya/Pinoy, 4 adults-only), challenges, daily questions
--   * get_room_state now returns the question hint and the game's tags
-- =====================================================================

alter table pairplay.game_questions add column if not exists hint text check (char_length(hint) <= 500);

-- ---- categories
insert into pairplay.game_categories (slug, name, description, icon, sort_order) values
  ('truth-or-dare', 'Truth or Dare', 'Spill a secret or take a (kind) dare.', '🎭', 4),
  ('memory-lane', 'Memory Lane', 'Relive the moments that made your story.', '📸', 6),
  ('deep-conversations', 'Deep Conversations', 'Slow down and really connect.', '🌊', 8),
  ('who-knows-who-better', 'Who Knows Who Better?', 'Put your knowledge of each other to the test.', '🧠', 7),
  ('bisaya-pinoy', 'Bisaya & Pinoy', 'Games with Visayan flavor: fiesta, videoke, lechon, big families and island trips.', '🌴', 15),
  ('init-18', 'Init 🔥 (18+)', 'Adults-only flirty games. Consent first, skip anything.', '🔥', 16)
on conflict (slug) do nothing;

-- ---- room snapshot: + question hint, + game tags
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
    'game', (select jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title, 'engine', g.engine, 'tags', g.tags,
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
            'id', q.id, 'prompt', q.prompt, 'hint', q.hint, 'type', q.question_type, 'category', q.category,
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

-- ---- seeding helper (dropped at the end)
create or replace function pairplay_private.seed_q2(
  p_game text, p_cat text, p_prompt text, p_hint text, p_opts text[], p_correct int,
  p_type text, p_diff text, p_points int
) returns void language plpgsql as $$
declare v_gid uuid; v_qid uuid; i int; v_o text; v_emoji text; v_label text;
begin
  select id into v_gid from pairplay.games where slug = p_game;
  if v_gid is null then raise exception 'unknown game %', p_game; end if;
  insert into pairplay.game_questions (game_id, category, prompt, hint, question_type, difficulty, points)
  values (v_gid, p_cat, p_prompt, p_hint, p_type, p_diff, p_points) returning id into v_qid;
  for i in 1 .. coalesce(array_length(p_opts, 1), 0) loop
    v_o := p_opts[i];
    if position('|' in v_o) > 0 then v_emoji := split_part(v_o, '|', 1); v_label := substr(v_o, position('|' in v_o) + 1);
    else v_emoji := null; v_label := v_o; end if;
    insert into pairplay.game_question_options (question_id, label, emoji, position) values (v_qid, v_label, v_emoji, i);
  end loop;
  if p_correct is not null then
    insert into pairplay.game_question_keys (question_id, correct_option_id)
    select v_qid, id from pairplay.game_question_options where question_id = v_qid and position = p_correct;
  end if;
end $$;

do $pack$
begin
  -- An earlier draft of this pack was written in the Bisaya LANGUAGE. If it is installed, retire it (deactivate, keep any past results).
  update pairplay.games set is_active = false where slug = any(array['pili-a-bisaya', 'kani-o-kana', 'bisaya-trivia', 'unsa-ni', 'kasing-kasing', 'handumanan', 'tinuod-o-hagit', 'init-pili-a', 'init-tinuod-hagit', 'init-kilala-ko-ka', 'init-kani-kana']);
  update pairplay.challenges set is_active = false where couple_id is null and title = any(array['Padal-i og “Mingaw ko nimo”', 'Isulti ang “Salamat” og tinuod', 'Tulo ka rason nganong gihigugma tika', 'Ipadala ang imong paborito nga litrato namo', 'Magluto og Humba o Tinola (online)', 'Teleserye o K-drama marathon', 'Karaoke duet', 'Harana nga video call', 'Planuha ang atong sunod nga biyahe', 'Kamayan nga hapunon', 'Tinikling challenge', 'Voice message sa Bisaya']);
  update pairplay.daily_questions set is_active = false where category = 'bisaya';

  if exists (select 1 from pairplay.games where slug = 'wyr-bisaya') then
    raise notice 'PairPlay Bisaya pack already installed, skipping.';
    return;
  end if;

  -- Would You Rather: Bisaya Edition 🌴
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'wyr-bisaya', 'Would You Rather: Bisaya Edition 🌴', 'Fiesta feasts, videoke nights, pasalubong and island trips: would-you-rathers with that Visayan vibe. Do you two think alike?', '1. Two choices appear.
2. Pick secretly.
3. Reveal together, matching picks score points.
Tips under a question explain local terms.', c.id, 'match_choice', '{"emoji": "🏝️", "from": "#F59E0B", "to": "#DC2626"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny', 'romantic'], '{}'::jsonb, 12, null, 10, true, 11
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('wyr-bisaya', 'funny', 'Would you rather sing "My Way" at the videoke in front of everyone, or dance at the fiesta in front of everyone?', 'Videoke = Filipino karaoke. "My Way" is its famously dramatic classic.', array['🎤|Sing at videoke', '💃|Dance at the fiesta'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'funny', 'Would you rather eat lechon every day for a month, or never eat lechon again?', 'Lechon = whole roast pig, the star of every fiesta (Cebu is famous for it).', array['🐖|Lechon daily', '🚫|No more lechon'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'funny', 'Would you rather get stuck in Cebu traffic for 3 hours, or stuck in a jeepney with a very loud speaker?', null, array['🚗|Cebu traffic', '🔊|Loud jeepney'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'funny', 'Would you rather be the family videoke host at every reunion, or the designated photographer?', null, array['🎙️|Videoke host', '📸|Photographer'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'funny', 'Would you rather have your lola keep feeding you until you can''t move, or hear your lolo tell the same story ten times?', 'Lola/Lolo = grandma/grandpa.', array['🍚|Lola feeds you', '👴|Lolo''s story'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'romantic', 'Would you rather get a harana (serenade) at your window, or a love letter delivered by your barkada?', 'Harana = a traditional serenade. Barkada = group of close friends.', array['🎸|Harana', '💌|Letter via barkada'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'romantic', 'Would you rather have a candlelit dinner, or a kamayan feast on the beach?', 'Kamayan = eating with your hands, no utensils.', array['🕯️|Candlelit dinner', '🤲|Kamayan on the beach'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'romantic', 'Would you rather get a surprise trip to Bohol, or a surprise trip to Siargao?', null, array['🐒|Bohol', '🏄|Siargao'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'romantic', 'Would you rather slow dance in the kitchen, or dance together at the fiesta?', null, array['🥰|Kitchen slow dance', '🎉|Fiesta dance'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'romantic', 'Would you rather watch a sunset on a Panglao beach, or stargaze from a rooftop?', null, array['🌇|Panglao sunset', '⭐|Rooftop stars'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'travel', 'Would you rather go island hopping in Bantayan, or canyoneering at Kawasan Falls?', null, array['🏝️|Island hopping', '💦|Canyoneering'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'travel', 'Would you rather swim in the sardine run at Moalboal, or hike up Osmeña Peak?', 'Osmeña Peak is the highest point in Cebu.', array['🐟|Sardine run', '⛰️|Osmeña Peak'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'travel', 'Would you rather take a ferry across the Visayas, or a quick flight?', null, array['🚢|Ferry', '✈️|Flight'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'travel', 'Would you rather celebrate Sinulog in Cebu, or Masskara in Bacolod?', 'Two of the biggest festivals in the Visayas.', array['🥁|Sinulog', '🎭|Masskara'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'travel', 'Would you rather camp in the mountains, or stay at a beach resort?', null, array['⛺|Camping', '🏨|Resort'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'lifestyle', 'Would you rather live in the city, or in the province (probinsya)?', null, array['🏙️|City', '🌴|Province'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'lifestyle', 'Would you rather cook sinigang together, or grill fresh fish by the sea?', null, array['🍲|Sinigang', '🔥|Grilled fish'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'lifestyle', 'Would you rather wake up early for mass, or stay up late for a videoke night?', null, array['⛪|Early mass', '🎤|Late videoke'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'lifestyle', 'Would you rather commute by jeepney, or by tricycle?', null, array['🚌|Jeepney', '🛺|Tricycle'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'lifestyle', 'Would you rather spend a typhoon day at home with champorado and movies, or a sunny beach day?', 'Champorado = sweet chocolate rice porridge, a rainy-day favorite.', array['🌧️|Rainy day in', '☀️|Sunny beach'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather meet my whole clan at once, or meet my relatives one tita at a time?', 'Tita = aunt.', array['👨‍👩‍👧‍👦|Whole clan', '👩|One tita at a time'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather always arrive early, or always run on "Filipino time"?', null, array['⏰|Always early', '🐢|Filipino time'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather say "I love you" out loud, or show it by always feeding each other?', 'Food is a big love language here!', array['💬|Say it', '🍽️|Feed each other'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather my family insist you stay for lunch every visit, or insist you take home pasalubong?', 'Pasalubong = a gift you bring back from a trip.', array['🍛|Stay for lunch', '🎁|Take pasalubong'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather talk through a problem right away, or cool off first?', null, array['🗣️|Talk now', '🌿|Cool off first'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'relationship', 'Would you rather text all day, or call every night?', null, array['💬|Text', '📞|Call'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'pinoy', 'Would you rather have a Filipino Christmas with all the trimmings, or New Year''s Eve with lots of fireworks?', null, array['🎄|Pasko', '🎆|New Year'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'pinoy', 'Would you rather watch a teleserye marathon, or a K-drama marathon?', null, array['📺|Teleserye', '🇰🇷|K-drama'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'pinoy', 'Would you rather run your own small negosyo, or work for a big company?', 'Negosyo = business.', array['🏪|Own negosyo', '🏢|Company job'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('wyr-bisaya', 'pinoy', 'Would you rather join a town fiesta, or a family reunion?', null, array['🎉|Fiesta', '👨‍👩‍👧|Reunion'], null, 'choice', 'easy', 10);

  -- This or That: Pinoy Edition 🍚
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'this-or-that-pinoy', 'This or That: Pinoy Edition 🍚', 'Sinigang or adobo? Fiesta or reunion? Quick-fire Pinoy favorites: how often do you two match?', '1. Two options appear.
2. Pick your favorite in secret.
3. Reveal together and see your match percentage.', c.id, 'match_choice', '{"emoji": "🍚", "from": "#16A34A", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny'], '{}'::jsonb, 15, null, 8, false, 12
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Coffee or salabat?', 'Salabat = hot ginger tea.', array['☕|Coffee', '🍵|Salabat'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Sinigang or adobo?', null, array['🍲|Sinigang', '🍖|Adobo'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Halo-halo or mais con yelo?', null, array['🍧|Halo-halo', '🌽|Mais con yelo'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Lechon or chicken inasal?', null, array['🐖|Lechon', '🍗|Inasal'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Mango or banana?', null, array['🥭|Mango', '🍌|Banana'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Pandesal or puto?', 'Puto = steamed rice cake.', array['🥖|Pandesal', '🍙|Puto'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Puso or plain rice?', 'Puso = rice cooked in a woven coconut-leaf pouch, popular in Cebu.', array['🍙|Puso', '🍚|Plain rice'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Tinola or humba?', 'Humba = sweet-savory braised pork.', array['🍲|Tinola', '🥘|Humba'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Breakfast at home or at a carinderia?', 'Carinderia = small local eatery.', array['🏠|At home', '🍽️|Carinderia'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'food', 'Dried danggit or tuyo?', 'Both are dried fish, a classic breakfast side.', array['🐟|Danggit', '🐠|Tuyo'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'weather', 'Cold weather or hot weather?', null, array['❄️|Cold', '☀️|Hot'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'weather', 'Rain or sunshine?', null, array['🌧️|Rain', '🌞|Sunshine'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'weather', 'Sea or river?', null, array['🌊|Sea', '🏞️|River'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'weather', 'Beach or mountains?', null, array['🏖️|Beach', '⛰️|Mountains'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Christmas or New Year?', null, array['🎄|Christmas', '🎆|New Year'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Teleserye or K-drama?', null, array['📺|Teleserye', '🇰🇷|K-drama'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Videoke or dance floor?', null, array['🎤|Videoke', '💃|Dance floor'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Text or call?', null, array['💬|Text', '📞|Call'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Jeepney or tricycle?', null, array['🚌|Jeepney', '🛺|Tricycle'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Barkada time or family time?', 'Barkada = your group of close friends.', array['🧑‍🤝‍🧑|Barkada', '👨‍👩‍👧|Family'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Tsinelas or sneakers?', 'Tsinelas = flip-flops, the national footwear!', array['👡|Tsinelas', '👟|Sneakers'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Simbang Gabi or Noche Buena?', 'Simbang Gabi = nine dawn masses before Christmas. Noche Buena = Christmas Eve feast.', array['⛪|Simbang Gabi', '🍽️|Noche Buena'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Videoke night or movie night?', null, array['🎙️|Videoke night', '🎬|Movie night'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('this-or-that-pinoy', 'life', 'Cook at home or eat out?', null, array['🍳|Cook at home', '🍴|Eat out'], null, 'choice', 'easy', 10);

  -- Pinoy & Visayas Trivia 🌴
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'pinoy-trivia', 'Pinoy & Visayas Trivia 🌴', 'Festivals, islands, food and history from the Philippines and the Visayas. Who knows more?', '1. A question appears with four answers.
2. Answer before the timer ends.
3. Correct answers score points.
4. Highest score wins bragging rights (friendly only!).', c.id, 'trivia', '{"emoji": "🌴", "from": "#2563EB", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'funny'], '{}'::jsonb, 10, 25, 12, true, 13
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Where are the Chocolate Hills?', null, array['Cebu', 'Leyte', 'Bohol', 'Samar'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Which city is called the "Queen City of the South"?', null, array['Dumaguete', 'Iloilo City', 'Davao City', 'Cebu City'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'history', 'Who fought Magellan at Mactan in 1521?', null, array['Lapu-Lapu', 'Datu Puti', 'Sultan Kudarat', 'Rajah Humabon'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'What is the highest mountain in the Philippines?', null, array['Mt. Apo', 'Mt. Mayon', 'Mt. Pulag', 'Mt. Kanlaon'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Which island is famous for the tarsier?', null, array['Camiguin', 'Bohol', 'Mindoro', 'Siquijor'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'Which January festival in Cebu honors the Santo Niño?', null, array['Masskara', 'Sinulog', 'Dinagyang', 'Kadayawan'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'Where is the Masskara Festival held?', null, array['Cebu City', 'Bacolod', 'Baguio', 'Davao City'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'Where is the Kadayawan Festival held?', null, array['Iloilo City', 'Davao City', 'Zamboanga', 'Tacloban'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'food', 'Which city is known for La Paz batchoy?', null, array['Iloilo City', 'Dumaguete', 'Tagbilaran', 'Cebu City'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'food', 'What is "puso", popular in Cebu?', null, array['Pork soup', 'A kind of bread', 'Rice cooked in a woven coconut-leaf pouch', 'Fried fish'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'food', 'Cebu''s "tuslob buwa" is best described as...', 'Diners dip puso into a rich, savory pork-based broth.', array['A dessert', 'A dipping broth eaten with puso', 'A drink', 'Fried fish'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Which island is nicknamed the "Island of Fire" (Isla del Fuego)?', null, array['Siquijor', 'Boracay', 'Bohol', 'Guimaras'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Where is Kawasan Falls?', null, array['Bohol', 'Davao', 'Badian, Cebu', 'Palawan'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Where can you famously swim near whale sharks?', null, array['Boracay', 'Siargao', 'Oslob, Cebu', 'Baguio'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'What is the capital of the Philippines?', null, array['Manila', 'Davao City', 'Cebu City', 'Quezon City'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'About how many islands does the Philippines have?', null, array['12,000', '1,000', '3,500', '7,641'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'Which national dance uses bamboo poles?', null, array['Cariñosa', 'Tinikling', 'Pandanggo', 'Singkil'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'What are the nine dawn masses before Christmas called?', null, array['Flores de Mayo', 'Simbang Gabi', 'Pabasa', 'Santacruzan'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Which "Island Born of Fire" has a Sunken Cemetery?', null, array['Samar', 'Mindoro', 'Camiguin', 'Siquijor'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'geography', 'Which city is called the "City of Gentle People"?', null, array['Cebu City', 'Ormoc', 'Tagum', 'Dumaguete'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'history', 'Who is the national hero of the Philippines?', null, array['Apolinario Mabini', 'Andres Bonifacio', 'Jose Rizal', 'Emilio Aguinaldo'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'culture', 'What is the national flower of the Philippines?', null, array['Rose', 'Gumamela', 'Sampaguita', 'Santan'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'food', 'Where does chicken inasal come from?', null, array['Cebu City', 'Zamboanga', 'Baguio', 'Bacolod'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pinoy-trivia', 'history', 'When is Philippine Independence Day?', null, array['July 4', 'August 21', 'December 30', 'June 12'], 4, 'choice', 'easy', 10);

  -- Fiesta Truth or Dare 🎭
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'fiesta-truth-or-dare', 'Fiesta Truth or Dare 🎭', 'Truth or Dare with fiesta energy: videoke confessions, family stories and playful dares. Skip anything, no penalty.', '1. Take turns choosing Truth, Dare or Random.
2. Answer the truth or do the dare.
3. Skip anything you are not comfortable with, always free.
4. Completed dares score points.', c.id, 'truth_dare', '{"emoji": "🎉", "from": "#DC2626", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'funny', 'romantic'], '{}'::jsonb, 10, null, 20, false, 14
    from pairplay.game_categories c where c.slug = 'truth-or-dare';
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'What is your most embarrassing videoke moment?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'Which of my relatives do you find the funniest, and why?', 'Tito/Tita = uncle/aunt.', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'What is the silliest thing you have ever cried over?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'When did you first realize you liked me?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'What is your favorite memory of us so far?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'What was your first impression of me?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'personal', 'What is something you are secretly proud of?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'personal', 'What dish reminds you most of home, and who made it?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'personal', 'What is the best thing your parents taught you?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'adventure', 'Where would you take me on a spontaneous trip tomorrow: Bohol, Siargao or somewhere else?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'adventure', 'What is the bravest thing you have ever tried?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'date-night', 'What does your perfect date look like from start to finish?', null, null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'Dance tinikling in the living room for 30 seconds.', 'Tinikling = the bamboo-pole dance. Pretend poles are fine!', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'Sing the chorus of your favorite videoke song, with full drama.', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'Do your best impression of a scolding nanay (mom).', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'funny', 'Be the fiesta host: invite your partner to the table with a big "Kaon na!" and serve an imaginary feast.', '"Kaon na" = "Let''s eat!"', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'Tell your partner three reasons you love them.', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'Write a short poem for your partner and read it aloud.', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'romantic', 'Serenade your partner with a harana, any song.', 'Harana = a traditional serenade.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'personal', 'Show the last photo on your phone and tell the story.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'adventure', 'Do a 30-second victory dance like you just won the lottery.', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'adventure', 'Plan a surprise mini-trip this week and pick the date now.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'date-night', 'Describe your partner''s outfit like a fashion commentator.', null, null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('fiesta-truth-or-dare', 'date-night', 'Pick a song and slow dance for one minute.', null, null, null, 'dare', 'easy', 10);

  -- Pamilya & Pangarap 💭
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'pamilya-pangarap', 'Pamilya & Pangarap 💭', 'Deep talk about family, hometown, values and dreams, the things that matter in Filipino and Visayan life. No points, just connection.', '1. A conversation starter appears.
2. Write your honest answer.
3. Reveal together, then talk about it.
4. No points. Skip anything you prefer not to answer.
Pamilya = family. Pangarap = dream.', c.id, 'open_share', '{"emoji": "💭", "from": "#7C3AED", "to": "#0EA5E9"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'deep', 'romantic', 'future-together'], '{}'::jsonb, 7, null, 25, false, 15
    from pairplay.game_categories c where c.slug = 'deep-conversations';
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'What does "family comes first" mean to you in real life?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'What did your parents sacrifice for you that you only understood later?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'Who in your family shaped you the most, and how?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'How do we want to balance supporting our families with building our own life?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'How should we split holidays between both of our families?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'family', 'How would we like to care for our parents as they get older?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'hometown', 'What do you miss most about your hometown or province?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'hometown', 'What dish tastes like home to you, and what memory comes with it?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'hometown', 'Is there a family tradition (fiesta, reunion, Christmas) you want us to keep alive?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'hometown', 'Where would you love for us to live one day, and why?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'values', 'What does a healthy relationship look like to you?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'values', 'How do we handle disagreements without hurting each other?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'values', 'What helps you feel safe sharing hard things with me?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'values', 'What does faith or spirituality mean in our life together?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'values', 'What could I do so you feel more heard?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'dreams', 'What is a dream (pangarap) you have never said out loud?', 'Pangarap = dream or aspiration.', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'dreams', 'What does success mean to you beyond money?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'dreams', 'How can I best support your goals right now?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'dreams', 'What would your ordinary Tuesday look like in five years?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'What is a small thing I do that makes your day better?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'When do you feel closest to me?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'What is something you wish I understood better about you?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'If one of us had to work far away for a while, how would we stay close?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'What is the smallest thing that made you fall for me?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('pamilya-pangarap', 'connection', 'What tradition would you like us to start together?', null, null, null, 'text', 'easy', 10);

  -- Our Story, Bisaya Style 📸
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'our-story-bisaya', 'Our Story, Bisaya Style 📸', 'Memory Lane with a Visayan twist: first fiesta, first lunch with the family, first pasalubong. Do your memories match?', '1. A question about your relationship appears.
2. Write what you remember.
3. Reveal together.
4. If your memories match, you both score. Add your own questions from the game page.', c.id, 'compare_judge', '{"emoji": "📸", "from": "#EC4899", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'romantic', 'love-romance'], '{}'::jsonb, 8, null, 15, false, 16
    from pairplay.game_categories c where c.slug = 'memory-lane';
  perform pairplay_private.seed_q2('our-story-bisaya', 'beginnings', 'Where did we first meet?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'beginnings', 'What did you first notice about me?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'beginnings', 'What did we talk about the very first time we chatted?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'beginnings', 'Who first said "I love you", and where were we?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'dates', 'What was our first date?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'dates', 'What did we eat on our first date?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'dates', 'What did you wear on our first date?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'dates', 'What was the first movie or show we watched together?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'dates', 'What was our best date ever?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'family', 'What was it like the first time I met your family?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'family', 'What was the first meal we shared with the family?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'family', 'What was the first fiesta, Christmas or reunion we spent together?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'gifts', 'What was the first gift I gave you?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'gifts', 'What was the first pasalubong we brought each other?', 'Pasalubong = a gift brought back from a trip.', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'trips', 'Where was our first trip together?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'trips', 'Which place do we both want to visit next?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'funny', 'What is the funniest thing that has happened to us?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'funny', 'What is our favorite videoke song to sing together?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'us', 'What is our song?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('our-story-bisaya', 'us', 'What is a small daily ritual that is just ours?', null, null, null, 'text', 'easy', 10);

  -- How Well Do You Know Me? Bisaya Edition 🧠
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'kilala-bisaya', 'How Well Do You Know Me? Bisaya Edition 🧠', 'One of you answers about themselves (comfort food, videoke song, what they say when surprised), the other guesses. Very Visayan, very fun.', '1. The star of the round answers honestly about themselves.
2. Their partner guesses what they said.
3. Answers stay hidden until both are in, then are revealed together.
4. The star decides if the guess was right. Right guesses score points.', c.id, 'guess_subject', '{"emoji": "🧠", "from": "#8B5CF6", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny', 'get-to-know-each-other'], '{}'::jsonb, 10, null, 15, false, 17
    from pairplay.game_categories c where c.slug = 'who-knows-who-better';
  perform pairplay_private.seed_q2('kilala-bisaya', 'food', 'What is your go-to comfort food on a rainy day?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'food', 'What is your favorite street food?', 'Think barbecue, ngohiong, fish balls or bibingka.', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'food', 'Which dish do you always ask for seconds of at a fiesta?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'food', 'What would you cook to impress my parents?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'food', 'What is your favorite pasalubong to bring home?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'habits', 'What do you say when you are surprised or shocked?', 'Like "Hala!", "Oy!", "Bitaw!" or "Ay!".', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'habits', 'What is your videoke go-to song?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'habits', 'What is your most-used phrase in texts?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'habits', 'What time do you really wake up on a free day?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'habits', 'What is your ritual when you arrive at a relative''s house?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'places', 'What is your favorite place in the Visayas or the Philippines?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'places', 'Which beach or island is your dream trip?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'places', 'What do you miss most when you are away from home?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'feelings', 'What is your biggest commute pet peeve?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'feelings', 'What always makes you laugh?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'feelings', 'What stresses you out more than it should?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'dreams', 'What is your dream job if anything were possible?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'dreams', 'What is on your bucket list?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'us', 'What is your favorite thing we do together?', null, null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kilala-bisaya', 'us', 'What nickname do you secretly love being called?', 'Endearments like "Day", "Dong", "Inday", "Palangga" or "Mahal" are common.', null, null, 'text', 'easy', 10);

  -- Init: Would You Rather 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-wyr', 'Init: Would You Rather 🔥 (18+)', 'Flirty would-you-rathers for adult couples. Playful, a little bold, always consensual.', '1. Two flirty choices appear.
2. Pick secretly, then reveal together.
3. Match? Points and kilig (butterflies)!
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty. ("Init" means hot in Bisaya.)', c.id, 'match_choice', '{"emoji": "🔥", "from": "#BE123C", "to": "#6D28D9"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 12, null, 10, false, 18
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather share one long kiss, or lots of tiny kisses?', null, array['😘|One long kiss', '💋|Many tiny kisses'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather give a massage, or receive one?', null, array['💆|Give', '🛀|Receive'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather whisper something flirty in public, or send a flirty text during a meeting?', null, array['🗣️|Whisper', '📱|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather wear matching pajamas, or steal your partner''s hoodie?', null, array['👯|Matching pajamas', '🧥|Steal the hoodie'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather share a bubble bath, or have breakfast in bed?', null, array['🛁|Bubble bath', '🥞|Breakfast in bed'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather slow dance in the kitchen at midnight, or take a midnight swim?', null, array['💃|Slow dance', '🏊|Midnight swim'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather cuddle until morning, or have a movie marathon in bed?', null, array['🤗|Cuddle till morning', '🎬|Movie marathon'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather tease in public, or tease once you get home?', null, array['😏|In public', '🏠|At home'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather get a naughty note, or a whispered message?', null, array['💌|Note', '🗣️|Whisper'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather have a candlelit dinner, or a beach picnic at night?', null, array['🕯️|Candlelit dinner', '🌌|Beach picnic'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather take the lead tonight, or let your partner lead?', null, array['🧭|I lead', '💞|You lead'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather get a kiss on the neck, or on the ear?', null, array['😚|Neck', '👂|Ear'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather make a dance video together, or a cheesy kissing selfie?', null, array['💃|Dance video', '🤳|Kissing selfie'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather have only candlelight, or fairy lights?', null, array['🕯️|Candles', '✨|Fairy lights'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather give a naughty compliment, or a sweet one?', null, array['😈|Naughty', '🥰|Sweet'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather dress up sexy tonight, or keep it simple but lovely?', null, array['👗|Sexy', '👕|Simple'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather flirt in front of friends, or only behind closed doors?', null, array['👯|In front of friends', '🚪|Behind closed doors'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather have a hotel staycation, or a resort weekend?', null, array['🏨|Staycation', '🌴|Resort'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather stargaze together, or watch a movie together?', null, array['⭐|Stargaze', '🍿|Movie'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather send a voice message with a whisper, or a text with a spicy emoji?', null, array['🎙️|Voice message', '😏|Spicy emoji'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather slow-burn teasing, or direct flirting?', null, array['🔥|Slow burn', '😉|Direct'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'romantic', 'Would you rather have a morning kiss, or a midnight kiss?', null, array['🌅|Morning', '🌙|Midnight'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather get a shoulder massage, or a foot massage?', null, array['💆|Shoulders', '🦶|Feet'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-wyr', 'flirty', 'Would you rather get a surprise kiss, or a surprise hug from behind?', null, array['💋|Kiss', '🤗|Hug from behind'], null, 'choice', 'spicy', 10);

  -- Init: Truth or Dare 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-truth-dare', 'Init: Truth or Dare 🔥 (18+)', 'Flirty truth or dare for adult couples: tease, kilig and playful dares. Skip anything, always free.', '1. Choose Truth, Dare or Random.
2. Only do what you are both comfortable with.
3. Skip anything, no penalty.
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty. ("Init" means hot in Bisaya.)', c.id, 'truth_dare', '{"emoji": "😈", "from": "#9F1239", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 10, null, 20, false, 19
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What was your very first naughty thought about me?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What is the sexiest thing about me to you?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Where is your favorite place to be kissed?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'What is your most romantic fantasy date?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What makes you blush when I am around?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What song is the sexiest to you?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'What little thing can I do that gives you kilig (butterflies)?', 'Kilig = that fluttery, giddy feeling of romantic excitement.', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What is your favorite outfit on me?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'What is the naughtiest message you have thought of sending me?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'What is the boldest date idea you want to try?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'When did I give you the most kilig?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Kiss your partner''s neck for 10 seconds (only if you are both comfortable).', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Whisper one naughty secret to your partner.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'Slow dance for one minute, held close.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Massage your partner''s shoulders for one minute.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Pose like a magazine model and try your smoldering look.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'Name three things you love most about your partner, with a little tease.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Give your partner one long kiss.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Record a naughty good-night voice message and play it.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', '30 seconds of eye contact without laughing.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Whisper the nickname you love calling your partner.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'romantic', 'A tight one-minute hug while you say how you feel.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-truth-dare', 'flirty', 'Pick one thing you adore about your partner''s looks and compliment it.', null, null, null, 'dare', 'spicy', 10);

  -- Init: Guess Me 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-guess-me', 'Init: Guess Me 🔥 (18+)', 'A flirty guessing game: one of you answers honestly, the other guesses. The star of the round decides who is right.', '1. The star of the round answers honestly about themselves.
2. Their partner guesses.
3. Reveal together; the star decides if the guess was right.
4. Right guesses score points.
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty. ("Init" means hot in Bisaya.)', c.id, 'guess_subject', '{"emoji": "😏", "from": "#BE185D", "to": "#4C1D95"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 8, null, 15, false, 20
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your favorite place to be kissed?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your sexiest song?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your ideal romantic night?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What do you like most that I wear?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your favorite nickname for me?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'Your favorite kind of kiss: quick or long?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What did you first notice about me that gave you butterflies?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What personality trait turns you on?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'Where would you like a romantic getaway for two?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your favorite time of day to cuddle?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What would you like me to wear on our next date?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'Which emoji is the naughtiest to you?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your hottest memory of us?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is the best compliment you have received?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your ideal date night in?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your favorite thing about me physically?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What is your favorite way to be loved?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-guess-me', 'init', 'What do you imagine us doing on our next free day?', null, null, null, 'text', 'spicy', 10);

  -- Init: This or That 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-this-or-that', 'Init: This or That 🔥 (18+)', 'Rapid-fire flirty preferences. How alike are your tastes?', '1. Two options appear, pick secretly.
2. Reveal together and compare.
3. Talk about it after each round!
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty. ("Init" means hot in Bisaya.)', c.id, 'match_choice', '{"emoji": "😉", "from": "#E11D48", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions'], '{}'::jsonb, 12, null, 8, false, 21
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Ear or neck kisses?', null, array['👂|Ear', '😚|Neck'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Candles or fairy lights?', null, array['🕯️|Candles', '✨|Fairy lights'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Slow dance or party dance?', null, array['🥰|Slow dance', '🪩|Party dance'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Bubble bath or hot tub?', null, array['🛁|Bubble bath', '♨️|Hot tub'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Breakfast in bed or romantic dinner?', null, array['🥞|Breakfast in bed', '🍷|Dinner'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Whisper or text?', null, array['🗣️|Whisper', '📱|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Hug or kiss?', null, array['🤗|Hug', '😘|Kiss'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Flirty in public or at home?', null, array['😏|In public', '🏠|At home'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Night or morning, for romance?', null, array['🌙|Night', '🌅|Morning'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Hoodie or pajamas?', null, array['🧥|Hoodie', '👯|Pajamas'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Naughty voice message or naughty text?', null, array['🎙️|Voice message', '💬|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Massage or cuddle?', null, array['💆|Massage', '🤗|Cuddle'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Sweet tease or bold tease?', null, array['🍬|Sweet', '🌶️|Bold'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Resort or staycation?', null, array['🌴|Resort', '🏨|Staycation'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Slow burn or direct?', null, array['🔥|Slow burn', '😉|Direct'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Eye contact or holding hands?', null, array['👀|Eye contact', '🤝|Holding hands'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Mellow music or upbeat music?', null, array['🎷|Mellow', '🎶|Upbeat'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Cinema date or movie at home?', null, array['🎬|Cinema', '🛋️|At home'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Dressed up or casual?', null, array['👗|Dressed up', '👕|Casual'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-this-or-that', 'flirty', 'Sunrise cuddle or midnight cuddle?', null, array['🌅|Sunrise', '🌙|Midnight'], null, 'choice', 'spicy', 10);

  -- ---- challenges
  insert into pairplay.challenges (title, description, kind, points) values
    ('Send a "miss you" message', 'Send your partner a heartfelt "miss you" message with your favorite emoji.', 'daily', 5),
    ('Say a real thank you', 'Thank your partner for something specific they did today.', 'daily', 5),
    ('Three reasons I love you', 'Write 3 reasons you love your partner and send them.', 'daily', 10),
    ('Share a childhood photo from the province', 'Send a favorite photo from your childhood or hometown, with the story behind it.', 'daily', 5),
    ('Cook a Pinoy dish together', 'Cook a Filipino dish at the same time on a video call: sinigang, tinola, humba or adobo.', 'weekly', 25),
    ('Teleserye or K-drama night', 'Watch an episode together in sync and share your reactions.', 'weekly', 20),
    ('Videoke duet', 'Sing a duet over video call. Any OPM or videoke classic counts.', 'weekly', 20),
    ('Harana over video call', 'Serenade your partner over a call, extra points for a love song from the Visayas!', 'weekly', 30),
    ('Plan your Visayas trip', 'Plan a trip: Cebu, Bohol, Siargao, Davao... pick dates and a budget.', 'anytime', 25),
    ('Kamayan dinner date', 'Have a kamayan dinner (eating with your hands) for your next date night.', 'anytime', 20),
    ('Tinikling dance challenge', 'Learn the basics of tinikling together and record a short clip.', 'anytime', 20),
    ('Send a pasalubong surprise', 'Mail or hand-deliver a small pasalubong gift to your partner, just because.', 'anytime', 25),
    ('Share a family recipe', 'Share a family recipe and the story behind it, then cook it together.', 'anytime', 20);

  -- ---- daily questions
  insert into pairplay.daily_questions (question, category) values
    ('What is a Filipino or Visayan dish that instantly makes you feel at home?', 'pinoy'),
    ('Which fiesta, Christmas or family gathering memory makes you smile the most?', 'pinoy'),
    ('What is your favorite place in the Philippines, and why?', 'pinoy'),
    ('What is your favorite videoke song, and who would you duet it with?', 'pinoy'),
    ('If we could take a trip to any island in the Visayas next month, where would we go?', 'pinoy'),
    ('What is one thing your family does that you hope we will do too?', 'pinoy'),
    ('What pasalubong would you bring me from a trip?', 'pinoy'),
    ('What small thing did I do recently that made you feel cared for?', 'pinoy'),
    ('What is your favorite Pinoy movie or teleserye, and why?', 'pinoy'),
    ('What dish would you want to learn to cook from your family?', 'pinoy'),
    ('What is the best advice your parents or grandparents gave you?', 'pinoy'),
    ('What do you miss most about the province when you are far away?', 'pinoy'),
    ('What is your idea of a perfect lazy Sunday with me?', 'pinoy'),
    ('Which song reminds you of us?', 'pinoy'),
    ('What are you grateful for today?', 'pinoy'),
    ('What is your smallest joy today?', 'pinoy'),
    ('What do you want us to keep doing in our relationship?', 'pinoy'),
    ('Who are you most grateful for in your life, and why?', 'pinoy');
end
$pack$;

drop function pairplay_private.seed_q2(text, text, text, text, text[], int, text, text, int);
