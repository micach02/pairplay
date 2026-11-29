-- =====================================================================
-- PairPlay · Migration 8 · Bisaya/Pinoy pack + adults-only "Init" games
-- Additive & idempotent: safe to run on a database that already has migrations 1-7.
--   * game_questions.hint  (English translation shown under Bisaya questions)
--   * 2 categories, 11 games (7 Bisaya/Pinoy, 4 adults-only), challenges, daily questions
--   * get_room_state now returns the question hint and the game's tags
-- =====================================================================

alter table pairplay.game_questions add column if not exists hint text check (char_length(hint) <= 500);

-- ---- categories
insert into pairplay.game_categories (slug, name, description, icon, sort_order) values
  ('truth-or-dare', 'Truth or Dare', 'Spill a secret or take a (kind) dare.', '🎭', 4),
  ('memory-lane', 'Memory Lane', 'Relive the moments that made your story.', '📸', 6),
  ('deep-conversations', 'Deep Conversations', 'Slow down and really connect.', '🌊', 8),
  ('bisaya-pinoy', 'Bisaya & Pinoy', 'Mga dula nga Bisaya-style: games with Filipino & Bisaya flavor.', '🌴', 15),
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
  if exists (select 1 from pairplay.games where slug = 'pili-a-bisaya') then
    raise notice 'PairPlay Bisaya pack already installed, skipping.';
    return;
  end if;

  -- Pili-a Ta! 🌴
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'pili-a-bisaya', 'Pili-a Ta! 🌴', 'Would You Rather, Bisaya style. Pili-a ang imong kapilian, unya tan-awa kung parehas mo sa imong palangga.', '1. Mogawas ang duha ka kapilian (two choices appear).
2. Pili-a sa tago ang imong gusto (pick secretly).
3. I-reveal ninyo duha sa pareho nga higayon.
4. Kung parehas mo, parehas ang puntos! Matching answers score points.
English hints are shown under each question.', c.id, 'match_choice', '{"emoji": "🏝️", "from": "#F59E0B", "to": "#DC2626"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny', 'romantic'], '{}'::jsonb, 12, null, 10, true, 11
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('pili-a-bisaya', 'funny', 'Unsay imong pilion: kanunay nga mokanta o kanunay nga mosayaw?', 'Which would you pick: always singing or always dancing?', array['🎤|Mokanta (Sing)', '💃|Mosayaw (Dance)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'funny', 'Unsay imong pilion: kada adlaw lechon o dili na gyud makatilaw og lechon?', 'Lechon every day, or never taste lechon again?', array['🐖|Lechon kada adlaw (Every day)', '🚫|Walay lechon (Never again)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'funny', 'Unsay imong pilion: mawala ang imong tsinelas o mawala ang imong cellphone?', 'Lose your slippers or lose your phone?', array['👡|Tsinelas (Slippers)', '📱|Cellphone (Phone)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'funny', 'Unsay imong pilion: videoke sa balay o videoke sa dalan?', 'Videoke at home or videoke on the street?', array['🏠|Sa balay (At home)', '🛣️|Sa dalan (On the street)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'funny', 'Unsay imong pilion: bugnaw nga ligo sa buntag o init nga sinina sa udto?', 'Cold shower in the morning or thick clothes at noon?', array['🚿|Bugnaw nga ligo (Cold shower)', '🧥|Init nga sinina (Thick clothes)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'romantic', 'Unsay imong pilion: harana sa imong bintana o sulat-kamot nga love letter?', 'A serenade at your window or a handwritten love letter?', array['🎸|Harana (Serenade)', '💌|Sulat (Love letter)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'romantic', 'Unsay imong pilion: candlelight dinner o kamayan sa baybayon?', 'Candlelight dinner or kamayan (eating by hand) on the beach?', array['🕯️|Candlelight dinner', '🤲|Kamayan sa baybayon'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'romantic', 'Unsay imong pilion: surprise nga biyahe o surprise nga party?', 'A surprise trip or a surprise party?', array['🧳|Biyahe (Trip)', '🎈|Party'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'romantic', 'Unsay imong pilion: motan-aw og sunset o motan-aw og sunrise uban sa imong palangga?', 'Watch a sunset or a sunrise with your partner?', array['🌇|Sunset', '🌅|Sunrise'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'romantic', 'Unsay imong pilion: slow dance sa kusina o sayaw sa fiesta?', 'Slow dance in the kitchen or dance at the fiesta?', array['🥰|Sa kusina (Kitchen)', '🎉|Sa fiesta (Fiesta)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'travel', 'Unsay imong pilion: baybayon o bukid?', 'Beach or mountains?', array['🏖️|Baybayon (Beach)', '⛰️|Bukid (Mountain)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'travel', 'Unsay imong pilion: Bohol o Siargao?', 'Bohol or Siargao?', array['🐒|Bohol', '🏄|Siargao'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'travel', 'Unsay imong pilion: Boracay o Palawan?', 'Boracay or Palawan?', array['🏝️|Boracay', '🛶|Palawan'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'travel', 'Unsay imong pilion: biyahe sa barko o biyahe sa eroplano?', 'Travel by ship or by plane?', array['🚢|Barko (Ship)', '✈️|Eroplano (Plane)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'travel', 'Unsay imong pilion: mag-camping sa bukid o mag-stay sa resort?', 'Camp in the mountains or stay at a resort?', array['⛺|Camping', '🏨|Resort'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'lifestyle', 'Unsay imong pilion: magpuyo sa syudad o magpuyo sa baryo?', 'Live in the city or in the barrio (countryside)?', array['🏙️|Syudad (City)', '🌴|Baryo (Countryside)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'lifestyle', 'Unsay imong pilion: mag-luto ta nga duha o mag-order na lang?', 'Cook together or just order food?', array['👩‍🍳|Mag-luto (Cook)', '🥡|Mag-order (Order)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'lifestyle', 'Unsay imong pilion: sayo mobangon o puyat?', 'Early riser or night owl?', array['🌅|Sayo mobangon (Early)', '🦉|Puyat (Night owl)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'lifestyle', 'Unsay imong pilion: tricycle o jeepney?', 'Tricycle or jeepney?', array['🛺|Tricycle', '🚌|Jeepney'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'lifestyle', 'Unsay imong pilion: ulan tibuok adlaw o init kaayo tibuok adlaw?', 'Rain all day or scorching heat all day?', array['🌧️|Ulan (Rain)', '☀️|Init kaayo (Very hot)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'relationship', 'Unsay imong pilion: mag-istorya dayon kung naay problema o magpabugnaw una?', 'Talk about a problem right away or cool off first?', array['🗣️|Istorya dayon (Talk now)', '🌿|Magpabugnaw (Cool off)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'relationship', 'Unsay imong pilion: kanunay mag-text o kanunay mag-tawag?', 'Always texting or always calling?', array['💬|Mag-text (Text)', '📞|Mag-tawag (Call)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'relationship', 'Unsay imong pilion: ikaw ang mo-plano sa matag date o ang imong palangga?', 'You plan every date, or your partner does?', array['🧭|Ako (Me)', '🎲|Ang akong palangga (My partner)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'relationship', 'Unsay imong pilion: regalo nga gipanagoan o pagkaon nga gilutoan para nimo?', 'A wrapped gift or a home-cooked meal made for you?', array['🎁|Regalo (Gift)', '🍲|Gilutoan (Home-cooked)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'relationship', 'Unsay imong pilion: taas nga gakos o halok sa agtang?', 'A long hug or a forehead kiss?', array['🤗|Gakos (Hug)', '😘|Halok sa agtang (Forehead kiss)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'pinoy', 'Unsay imong pilion: Pasko o Bag-ong Tuig?', 'Christmas or New Year?', array['🎄|Pasko (Christmas)', '🎆|Bag-ong Tuig (New Year)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'pinoy', 'Unsay imong pilion: fiesta sa lungsod o reunion sa pamilya?', 'Town fiesta or family reunion?', array['🎉|Fiesta', '👨‍👩‍👧|Reunion'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'pinoy', 'Unsay imong pilion: teleserye marathon o K-drama marathon?', 'Teleserye marathon or K-drama marathon?', array['📺|Teleserye', '🇰🇷|K-drama'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'pinoy', 'Unsay imong pilion: magpuyo sa Cebu o magpuyo sa Davao?', 'Live in Cebu or in Davao?', array['🏙️|Cebu', '🦅|Davao'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('pili-a-bisaya', 'pinoy', 'Unsay imong pilion: mag-negosyo o mag-trabaho sa kompanya?', 'Run your own business or work for a company?', array['🏪|Negosyo (Business)', '🏢|Kompanya (Company)'], null, 'choice', 'easy', 10);

  -- Kani o Kana? 🍚
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'kani-o-kana', 'Kani o Kana? 🍚', 'This or That nga puno og Pinoy nga paborito: pagkaon, panahon, ug kinabuhi. Parehas ba mo?', '1. Duha ka kapilian ang mogawas (two options).
2. Pili-a ang imong gusto sa tago.
3. I-reveal ug itan-aw ang imong match percentage.
English hints are shown under each question.', c.id, 'match_choice', '{"emoji": "🍚", "from": "#16A34A", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny'], '{}'::jsonb, 15, null, 8, false, 12
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Kape o Salabat?', 'Coffee or salabat (ginger tea)?', array['☕|Kape (Coffee)', '🍵|Salabat'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Sinigang o Adobo?', 'Sinigang or adobo?', array['🍲|Sinigang', '🍖|Adobo'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Halo-halo o Mais con yelo?', 'Halo-halo or mais con yelo?', array['🍧|Halo-halo', '🌽|Mais con yelo'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Lechon baboy o Lechon manok?', 'Roast pork or roast chicken?', array['🐖|Lechon baboy', '🍗|Lechon manok'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Mangga o Saging?', 'Mango or banana?', array['🥭|Mangga (Mango)', '🍌|Saging (Banana)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Pandesal o Puto?', 'Pandesal or puto (steamed rice cake)?', array['🥖|Pandesal', '🍙|Puto'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Puso o Kanin?', 'Puso (hanging rice) or plain rice?', array['🍙|Puso', '🍚|Kanin (Rice)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Tinola o Humba?', 'Tinola (ginger chicken soup) or humba (braised pork)?', array['🍲|Tinola', '🥘|Humba'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Pamahaw sa balay o pamahaw sa karenderya?', 'Breakfast at home or at a carinderia?', array['🏠|Sa balay (Home)', '🍽️|Karenderya'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'pagkaon', 'Magluto o mokaon sa gawas?', 'Cook at home or eat out?', array['🍳|Magluto (Cook)', '🍴|Sa gawas (Eat out)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'panahon', 'Bugnaw o Init?', 'Cold weather or hot weather?', array['❄️|Bugnaw (Cold)', '☀️|Init (Hot)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'panahon', 'Ulan o Sinag sa adlaw?', 'Rain or sunshine?', array['🌧️|Ulan (Rain)', '🌞|Sinag (Sunshine)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'panahon', 'Gabii o Buntag?', 'Night person or morning person?', array['🌙|Gabii (Night)', '🌅|Buntag (Morning)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'panahon', 'Dagat o Suba?', 'Sea or river?', array['🌊|Dagat (Sea)', '🏞️|Suba (River)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'panahon', 'Baybayon o Bukid?', 'Beach or mountains?', array['🏖️|Baybayon', '⛰️|Bukid'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Pasko o Bag-ong Tuig?', 'Christmas or New Year?', array['🎄|Pasko', '🎆|Bag-ong Tuig'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Teleserye o K-drama?', 'Teleserye or K-drama?', array['📺|Teleserye', '🇰🇷|K-drama'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Videoke o Sayaw?', 'Videoke or dancing?', array['🎤|Videoke', '💃|Sayaw (Dance)'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Mag-text o Mag-tawag?', 'Text or call?', array['💬|Mag-text', '📞|Mag-tawag'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Jeepney o Tricycle?', 'Jeepney or tricycle?', array['🚌|Jeepney', '🛺|Tricycle'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Barkada o Pamilya?', 'Time with friends (barkada) or with family?', array['🧑‍🤝‍🧑|Barkada', '👨‍👩‍👧|Pamilya'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Tsinelas o Sapatos?', 'Slippers or shoes?', array['👡|Tsinelas', '👟|Sapatos'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Simbang Gabi o Noche Buena?', 'Simbang Gabi (dawn masses) or Noche Buena (Christmas Eve feast)?', array['⛪|Simbang Gabi', '🍽️|Noche Buena'], null, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('kani-o-kana', 'kinabuhi', 'Videoke night o Movie night?', 'Videoke night or movie night?', array['🎙️|Videoke night', '🎬|Movie night'], null, 'choice', 'easy', 10);

  -- Tanong: Pinoy Trivia 🌴
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'bisaya-trivia', 'Tanong: Pinoy Trivia 🌴', 'Trivia bahin sa Pilipinas, Visayas, pagkaon ug kultura. Sino ang mas nahibalo?', '1. Mogawas ang pangutana nga naay upat ka tubag (4 choices).
2. Tubaga sa sulod sa oras (before the timer ends).
3. Ang saktong tubag naay puntos.
4. Kinsa ang mas daghan og puntos, siya ang daog (friendly lang!).
English hints are shown under each question.', c.id, 'trivia', '{"emoji": "🌴", "from": "#2563EB", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'funny'], '{}'::jsonb, 10, 25, 12, true, 13
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Asa makita ang Chocolate Hills?', 'Where are the Chocolate Hills?', array['Samar', 'Bohol', 'Leyte', 'Cebu'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsang lungsod ang gitawag nga ''Queen City of the South''?', 'Which city is called the ''Queen City of the South''?', array['Dumaguete', 'Cebu City', 'Iloilo City', 'Davao City'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'history', 'Kinsa ang nakig-away kang Magellan sa Mactan niadtong 1521?', 'Who fought Magellan at Mactan in 1521?', array['Rajah Humabon', 'Sultan Kudarat', 'Datu Puti', 'Lapu-Lapu'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsa ang labing taas nga bukid sa Pilipinas?', 'What is the highest mountain in the Philippines?', array['Mt. Mayon', 'Mt. Pulag', 'Mt. Kanlaon', 'Mt. Apo'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsang isla ang nailhan sa hayop nga tarsier?', 'Which island is famous for the tarsier?', array['Camiguin', 'Mindoro', 'Bohol', 'Siquijor'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Unsang festival ang gihimo kada Enero sa Cebu alang sa Santo Niño?', 'Which January festival in Cebu honors the Santo Niño?', array['Masskara', 'Dinagyang', 'Kadayawan', 'Sinulog'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Asa gihimo ang Masskara Festival?', 'Where is the Masskara Festival held?', array['Cebu City', 'Baguio', 'Bacolod', 'Davao City'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Asa gihimo ang Kadayawan Festival?', 'Where is the Kadayawan Festival held?', array['Tacloban', 'Zamboanga', 'Davao City', 'Iloilo City'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'food', 'Unsang lungsod ang nailhan sa ''La Paz Batchoy''?', 'Which city is known for ''La Paz Batchoy''?', array['Iloilo City', 'Tagbilaran', 'Cebu City', 'Dumaguete'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'food', 'Unsa ang ''puso'' nga sikat sa Cebu?', 'What is ''puso'' (popular in Cebu)?', array['Kanin nga giputos sa dahon sa lubi (Rice in coconut leaves)', 'Sabaw nga baboy (Pork soup)', 'Pritong isda (Fried fish)', 'Tinapay (Bread)'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'food', 'Ang ''tuslob buwa'' sa Cebu usa ka klase sa...', 'Cebu''s ''tuslob buwa'' is a kind of...', array['Ilimnon (Drink)', 'Pritong isda (Fried fish)', 'Panghimagas (Dessert)', 'Sawsawan nga gitusbokan og puso (Dipping broth for puso)'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsang isla ang gitawag og ''Isla del Fuego'' (Island of Fire)?', 'Which island is called ''Isla del Fuego'' (Island of Fire)?', array['Siquijor', 'Boracay', 'Bohol', 'Guimaras'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Asa makita ang Kawasan Falls?', 'Where is Kawasan Falls?', array['Badian, Cebu', 'Bohol', 'Palawan', 'Davao'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Asa ka makapanglangoy kauban ang mga whale shark?', 'Where can you swim with whale sharks?', array['Oslob, Cebu', 'Boracay', 'Baguio', 'Siargao'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsa ang kapital sa Pilipinas?', 'What is the capital of the Philippines?', array['Davao City', 'Quezon City', 'Manila', 'Cebu City'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Pila ka isla ang Pilipinas (gibana-bana)?', 'About how many islands does the Philippines have?', array['1,000', '12,000', '3,500', '7,641'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Unsa ang nasyonal nga sayaw nga gigamitan og kawayan?', 'Which national dance uses bamboo poles?', array['Tinikling', 'Pandanggo', 'Cariñosa', 'Singkil'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Unsa ang gitawag nga siyam ka buntag nga misa sa wala pa ang Pasko?', 'What are the nine dawn masses before Christmas called?', array['Simbang Gabi', 'Santacruzan', 'Pabasa', 'Flores de Mayo'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Asa ang ''Island Born of Fire'' nga naay Sunken Cemetery?', 'Which ''Island Born of Fire'' has a Sunken Cemetery?', array['Camiguin', 'Mindoro', 'Siquijor', 'Samar'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'geography', 'Unsang siyudad ang gitawag og ''City of Gentle People''?', 'Which city is called the ''City of Gentle People''?', array['Dumaguete', 'Tagum', 'Ormoc', 'Cebu City'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'history', 'Kinsa ang nasyonal nga bayani sa Pilipinas?', 'Who is the national hero of the Philippines?', array['Jose Rizal', 'Apolinario Mabini', 'Emilio Aguinaldo', 'Andres Bonifacio'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'culture', 'Unsa ang nasyonal nga bulak sa Pilipinas?', 'What is the national flower of the Philippines?', array['Rosas', 'Sampaguita', 'Gumamela', 'Santan'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'food', 'Taga-asa ang ''chicken inasal''?', 'Where is ''chicken inasal'' from?', array['Zamboanga', 'Bacolod', 'Baguio', 'Cebu City'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('bisaya-trivia', 'history', 'Kanus-a ang Independence Day sa Pilipinas?', 'When is Philippine Independence Day?', array['Hulyo 4 (July 4)', 'Hunyo 12 (June 12)', 'Disyembre 30 (December 30)', 'Agosto 21 (August 21)'], 2, 'choice', 'easy', 10);

  -- Unsa Ni? Bisaya Words 📖
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'unsa-ni', 'Unsa Ni? Bisaya Words 📖', 'Bisaya vocabulary quiz. Tun-i ang pulong sa imong palangga (learn each other’s words)!', '1. Mogawas ang usa ka Bisaya nga pulong.
2. Pili-a ang saktong pasabot (pick the right meaning).
3. Perfect para sa partner nga dili Bisaya, o para i-test ang imong kahibalo!
Tandaan: kini nga game mao ang Bisaya vocabulary quiz.', c.id, 'trivia', '{"emoji": "📖", "from": "#0EA5E9", "to": "#8B5CF6"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'funny'], '{}'::jsonb, 10, 20, 8, false, 14
    from pairplay.game_categories c where c.slug = 'bisaya-pinoy';
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''palangga''?', 'What does ''palangga'' mean?', array['Food', 'Clothes', 'Beloved / dear', 'House'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''lami''?', 'What does ''lami'' mean?', array['Delicious', 'Hot (temperature)', 'Expensive', 'Sleepy'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''gwapa / gwapo''?', 'What does ''gwapa / gwapo'' mean?', array['Pretty / handsome', 'Rich', 'Tall', 'Funny'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''salamat''?', 'What does ''salamat'' mean?', array['Sorry', 'Goodbye', 'Please', 'Thank you'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''mingaw''?', 'What does ''mingaw'' mean?', array['Sleepy', 'Angry', 'Lonely / missing someone', 'Hungry'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''nindot''?', 'What does ''nindot'' mean?', array['Heavy', 'Nice / beautiful', 'Late', 'Small'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''kapoy''?', 'What does ''kapoy'' mean?', array['Hungry', 'Tired', 'Happy', 'Cold'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''gutom''?', 'What does ''gutom'' mean?', array['Tired', 'Full', 'Hungry', 'Thirsty'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''busog''?', 'What does ''busog'' mean?', array['Hungry', 'Sleepy', 'Drunk', 'Full (from eating)'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''init''?', 'What does ''init'' mean?', array['Sweet', 'Wet', 'Hot', 'Cold'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''bugnaw''?', 'What does ''bugnaw'' mean?', array['Dry', 'Bitter', 'Cold', 'Hot'], 3, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''dako''?', 'What does ''dako'' mean?', array['Small', 'Big', 'Fast', 'Slow'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''gamay''?', 'What does ''gamay'' mean?', array['Heavy', 'Big', 'Tall', 'Small'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''daghan''?', 'What does ''daghan'' mean?', array['Many / a lot', 'Slow', 'Few', 'None'], 1, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''ayaw''?', 'What does ''ayaw'' mean?', array['Please', 'Don''t', 'Later', 'Yes'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''maayo''?', 'What does ''maayo'' mean?', array['Cheap', 'Late', 'Bad', 'Good / fine'], 4, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''dali''?', 'What does ''dali'' mean?', array['Slow', 'Quick / hurry', 'Wait', 'Sleep'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''hinay''?', 'What does ''hinay'' mean?', array['Heavy', 'Slow / gentle', 'Loud', 'Fast'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''unya''?', 'What does ''unya'' mean?', array['Never', 'Later / then', 'Yesterday', 'Now'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''bitaw''?', 'What does ''bitaw'' mean?', array['Maybe', 'Indeed / really', 'Never', 'Tomorrow'], 2, 'choice', 'easy', 10);
  perform pairplay_private.seed_q2('unsa-ni', 'pulong', 'Unsay pasabot sa ''Gihigugma tika''?', 'What does ''Gihigugma tika'' mean?', array['See you tomorrow', 'I am hungry', 'I miss you', 'I love you'], 4, 'choice', 'easy', 10);

  -- Pangutana sa Kasing-kasing 💭
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'kasing-kasing', 'Pangutana sa Kasing-kasing 💭', 'Lalom nga estorya sa Bisaya: pangutana nga makapaduol sa kasing-kasing. Walay puntos, kahiusa ra.', '1. Mogawas ang pangutana.
2. Isulat ang imong matinud-anon nga tubag (honest answer).
3. I-reveal ninyo duha, unya mag-istorya (talk about it).
4. Walay puntos. Laktawan ang dili nimo gusto tubagon.
English hints are shown under each question.', c.id, 'open_share', '{"emoji": "💭", "from": "#7C3AED", "to": "#0EA5E9"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'deep', 'romantic', 'future-together'], '{}'::jsonb, 7, null, 25, false, 15
    from pairplay.game_categories c where c.slug = 'deep-conversations';
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsugod', 'Unsa ang gamay nga butang nga akong gibuhat nga nakapalipay sa imong adlaw?', 'What small thing do I do that makes your day better?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsugod', 'Kanus-a ka labing gibati nga gipabilhan nako?', 'When do you feel most appreciated by me?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsugod', 'Unsa ang labing nindot nga handumanan nato nga kanunay nimong hinumdoman?', 'What is our best memory that you always remember?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'gibati', 'Unsay gusto nimo nga masabtan nako bahin nimo?', 'What do you wish I understood about you?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'gibati', 'Unsa ang imong gibati kung naay problema ta?', 'How do you feel when we have a problem?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'gibati', 'Unsa ang nakapabati nimo nga luwas nga mopaambit og lisud nga butang nako?', 'What helps you feel safe sharing hard things with me?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'gibati', 'Unsaon nimo pagpakita sa gugma kung walay mga pulong?', 'How do you show love without words?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'kaugalingon', 'Unsa ang imong gipasigarbo sa imong kaugalingon karong tuiga?', 'What are you proud of in yourself this year?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'kaugalingon', 'Unsa ang gusto nimo nga usbon sa imong kaugalingon?', 'What do you want to change about yourself?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'kaugalingon', 'Unsa ang labing malisud nga naagian nimo, ug unsay nakat-onan nimo?', 'What is the hardest thing you have been through, and what did you learn?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'kaugalingon', 'Unsa ang imong pagtan-aw sa kalampusan?', 'How do you define success?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'relasyon', 'Unsaon nimo pagpasabot ang maayong relasyon?', 'How would you describe a healthy relationship?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'relasyon', 'Unsa nga tradisyon ang gusto nimo nga atong sugdan?', 'What tradition would you like us to start?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'relasyon', 'Unsa ang gusto nimo nga atong buhaton sa umaabot?', 'What do you want us to do in the future?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'relasyon', 'Unsa ang pinakagamay nga butang nga nakapahigugma nimo nako?', 'What is the smallest thing that made you fall for me?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'damgo', 'Unsay damgo nga wala pa nimo mahisgoti kang bisan kinsa?', 'What dream have you never told anyone?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'damgo', 'Unsaon nako pagsuporta sa imong mga damgo karon?', 'How can I support your dreams right now?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'damgo', 'Asa nimo gusto nga mopuyo kita sa umaabot?', 'Where would you like us to live in the future?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pamilya', 'Unsay nakat-onan nimo sa imong pamilya bahin sa gugma?', 'What did you learn about love from your family?', null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pamilya', 'Unsa nga klase sa balay ang gusto nimo nga atong tukoron?', 'What kind of home do you want us to build?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pamilya', 'Unsa ang imong gipaabot nga kahimtang nato sa lima ka tuig?', 'Where do you picture us in five years?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsalig', 'Unsaon nato pagsulbad sa atong mga di-pagsinabtanay?', 'How should we handle our disagreements?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsalig', 'Unsa ang kinahanglan nako buhaton aron mas mabati nimo nga gipaminaw ka?', 'What can I do so you feel more heard?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsalig', 'Kanus-a ka labing nalipay nga kauban ako?', 'When were you happiest with me?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('kasing-kasing', 'pagsalig', 'Unsa ang imong paborito nga paagi sa pagpakita og gugma sa imong palangga?', 'What is your favorite way to show love to your partner?', null, null, 'text', 'easy', 10);

  -- Handumanan 📸
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'handumanan', 'Handumanan 📸', 'Memory Lane sa Bisaya. Hinumdomi ba ninyo ang inyong istorya? Parehas ba ang inyong tubag?', '1. Mogawas ang pangutana bahin sa inyong relasyon.
2. Isulat ang imong hinumdoman.
3. I-reveal ninyo duha.
4. Kung parehas ang handumanan, parehas ang puntos. Pwede ka usab maghimo og kaugalingong pangutana sa game page.
English hints are shown under each question.', c.id, 'compare_judge', '{"emoji": "📸", "from": "#EC4899", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'easy', array['bisaya', 'pinoy', 'romantic', 'love-romance'], '{}'::jsonb, 8, null, 15, false, 16
    from pairplay.game_categories c where c.slug = 'memory-lane';
  perform pairplay_private.seed_q2('handumanan', 'sugod', 'Asa ta una nagkita?', 'Where did we first meet?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'sugod', 'Unsa ang una nimong namatikdan nako?', 'What did you first notice about me?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'sugod', 'Unsa ang giistoryahan nato sa una nato nga tawag o chat?', 'What did we talk about in our first call or chat?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'sugod', 'Kinsa ang unang miingon og Gihigugma tika, ug asa mi?', 'Who first said "I love you", and where were we?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'date', 'Unsa ang una nato nga date?', 'What was our first date?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'date', 'Unsa ang atong gikaon sa una nato nga date?', 'What did we eat on our first date?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'date', 'Unsa ang imong gisul-ob sa una nato nga date?', 'What did you wear on our first date?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'date', 'Unsa nga pelikula ang una nato nga gitan-aw?', 'What was the first movie we watched together?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'date', 'Unsa ang labing nindot nga date nato?', 'What was our best date ever?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'gasa', 'Unsa ang una nakong gasa kanimo?', 'What was the first gift I gave you?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'biyahe', 'Asa ang atong unang biyahe nga magkauban?', 'Where was our first trip together?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'biyahe', 'Asa ang sunod nga lugar nga gusto natong adtoan?', 'What is the next place we both want to visit?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kataw-anan', 'Unsa ang labing kataw-anan nga nahitabo kanato?', 'What is the funniest thing that happened to us?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kataw-anan', 'Unsa ang atong inside joke?', 'What is our inside joke?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kataw-anan', 'Unsa ang labing makaulaw nga higayon nato?', 'What was our most embarrassing moment?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kita', 'Unsa ang atong kanta?', 'What is our song?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kita', 'Unsa ang atong gagmay nga ritwal matag adlaw?', 'What is our small daily ritual?', null, null, 'text', 'easy', 10);
  perform pairplay_private.seed_q2('handumanan', 'kita', 'Kanus-a ka nakaingon nga kini na gyud ang tawo?', 'When did you think "this is the one"?', null, null, 'text', 'easy', 10);

  -- Tinuod o Hagit 🎭
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'tinuod-o-hagit', 'Tinuod o Hagit 🎭', 'Truth or Dare nga Bisaya-style: tinuod nga tubag o kataw-anan nga hagit. Pwede ka molaktaw, walay silot!', '1. Mopili og Tinuod (Truth), Hagit (Dare) o Random.
2. Tubaga ang tinuod o buhata ang hagit.
3. Pwede nimo laktawan ang bisan unsa nga dili ka komportable, walay silot.
4. Ang nahuman nga hagit naay puntos.
English hints are shown under each card.', c.id, 'truth_dare', '{"emoji": "🎭", "from": "#DC2626", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'medium', array['bisaya', 'pinoy', 'funny', 'romantic'], '{}'::jsonb, 10, null, 20, false, 17
    from pairplay.game_categories c where c.slug = 'truth-or-dare';
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Unsa ang labing makaulaw nga nahitabo nimo sa publiko?', 'What is the most embarrassing thing that happened to you in public?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Unsa ang pinakakataw-anan nga butang nga imong gihilakan?', 'What is the silliest thing you have cried over?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Kanus-a nimo nahunahuna nga gusto nimo ako?', 'When did you realize you liked me?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Unsa ang paborito nimong handumanan nato?', 'What is your favorite memory of us?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Unsa ang imong unang impresyon nako?', 'What was your first impression of me?', null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'personal', 'Unsa ang sekreto nga proud ka bahin sa imong kaugalingon?', 'What is a secret you are proud of?', null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'personal', 'Unsa ang damgo nimo sa bata pa ka nga wala nimo mahisgoti?', 'What childhood dream have you never told anyone?', null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'personal', 'Unsa ang imong labing dako nga kahadlok sa relasyon?', 'What is your biggest fear in a relationship?', null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'adventure', 'Asa nimo ko dad-on kung mag-biyahe kita ugma?', 'Where would you take me on a spontaneous trip tomorrow?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'adventure', 'Unsa ang labing maisugon nga butang nga imong nasulayan?', 'What is the bravest thing you have tried?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'date-night', 'Unsa ang perpekto nimo nga date gikan sugod hangtod katapusan?', 'What is your perfect date from start to finish?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'date-night', 'Unsa ang bag-ong butang nga gusto nimo nga atong sulayan?', 'What new thing would you love us to try?', null, null, 'truth', 'easy', 5);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Mag-sayaw og tinikling sa sala sulod sa 30 segundos.', 'Dance tinikling in the living room for 30 seconds.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Kantaha ang imong palangga og harana, bisan unsang kanta.', 'Serenade your partner with any song.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Himoa ang imong labing maayo nga impresyon sa nanay nga nagsaway.', 'Do your best impression of a scolding mom.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'funny', 'Mag-Ingles uban sa Bisaya nga accent hangtod sa imong sunod nga turno.', 'Speak English with a thick Bisaya accent until your next turn.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Isulti ang tulo ka rason nganong gihigugma nimo ang imong palangga.', 'Tell three reasons you love your partner.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Sulati og mubo nga tula sa Bisaya alang sa imong palangga ug basaha.', 'Write a short poem in Bisaya for your partner and read it aloud.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'romantic', 'Sulati ang usa ka sentensya nga love note ug basaha kini.', 'Write a one-sentence love note and read it out.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'personal', 'Ipakita ang katapusang litrato sa imong cellphone ug asoyon ang istorya.', 'Show the last photo on your phone and tell the story.', null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'adventure', 'Mag-victory dance og 30 segundos nga daw nakadaog ka sa lotto.', 'Do a 30-second victory dance like you just won the lottery.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'adventure', 'Planuha ang surprise nga mini-biyahe karong semanaha ug pili-a ang petsa karon.', 'Plan a surprise mini-trip this week and pick the date now.', null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'date-night', 'Isulti ang sul-ob sa imong palangga nga daw usa ka fashion commentator.', 'Describe your partner’s outfit like a fashion commentator.', null, null, 'dare', 'easy', 10);
  perform pairplay_private.seed_q2('tinuod-o-hagit', 'date-night', 'Pili og kanta ug mag-slow dance og usa ka minuto.', 'Pick a song and slow dance for one minute.', null, null, 'dare', 'easy', 10);

  -- Init: Pili-a Ta 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-pili-a', 'Init: Pili-a Ta 🔥 (18+)', 'Flirty Would You Rather para sa mga hamtong. Maanyag, malingaw, ug kanunay may pagtahod.', '1. Duha ka flirty nga kapilian ang mogawas.
2. Pili-a sa tago, unya i-reveal ninyo.
3. Parehas mo? Puntos ug kilig!
English hints are shown under each question.
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty.', c.id, 'match_choice', '{"emoji": "🔥", "from": "#BE123C", "to": "#6D28D9"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 12, null, 10, false, 18
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: dugay nga halok o daghang gagmay nga halok?', 'One long kiss or many tiny kisses?', array['😘|Dugay nga halok (One long kiss)', '💋|Daghang gagmay (Many tiny kisses)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: mohilot sa imong palangga o hilutan sa imong palangga?', 'Give a massage or receive one?', array['💆|Mohilot (Give)', '🛀|Hilutan (Receive)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: bisbis nga flirty sa dalunggan o text nga flirty sa panahon sa meeting?', 'A flirty whisper in the ear or a flirty text during a meeting?', array['🗣️|Bisbis (Whisper)', '📱|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: magparehas og pajama o mangawat sa hoodie sa imong palangga?', 'Matching pajamas or stealing your partner’s hoodie?', array['👯|Parehas nga pajama', '🧥|Hoodie nga gikawat'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: bubble bath nga duha o pamahaw sa higdaanan?', 'A bubble bath for two or breakfast in bed?', array['🛁|Bubble bath', '🥞|Pamahaw sa higdaanan'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: slow dance sa kusina sa tungang gabii o swimming sa tungang gabii?', 'Slow dance in the kitchen at midnight or a midnight swim?', array['💃|Slow dance', '🏊|Swimming'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: gakos hangtod sa buntag o movie marathon sa higdaanan?', 'Cuddle until morning or a movie marathon in bed?', array['🤗|Gakos hangtod buntag', '🎬|Movie marathon'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: tease sa publiko o tease pag-abot sa balay?', 'Tease in public or tease once you get home?', array['😏|Sa publiko (In public)', '🏠|Sa balay (At home)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: naughty nga sulat o bisbis sa dalunggan?', 'A naughty note or a whisper in the ear?', array['💌|Sulat (Note)', '🗣️|Bisbis (Whisper)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: candlelight dinner o picnic sa baybayon sa gabii?', 'Candlelight dinner or a beach picnic at night?', array['🕯️|Candlelight dinner', '🌌|Picnic sa baybayon'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: ikaw ang mag-lead karong gabii o ang imong palangga?', 'You take the lead tonight, or your partner does?', array['🧭|Ako (Me)', '💞|Ang akong palangga (My partner)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: halok sa liog o halok sa dalunggan?', 'A kiss on the neck or on the ear?', array['😚|Liog (Neck)', '👂|Dalunggan (Ear)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: video nga naay sayaw o selfie nga duha nga naay halok?', 'A dance video or a kissing selfie for two?', array['💃|Sayaw (Dance)', '🤳|Selfie nga naay halok'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: kandila ra ang suga o fairy lights?', 'Only candles or fairy lights?', array['🕯️|Kandila (Candles)', '✨|Fairy lights'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: compliment nga naughty o compliment nga sweet?', 'A naughty compliment or a sweet one?', array['😈|Naughty', '🥰|Sweet'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: magsul-ob og sexy karong gabii o simple pero nindot?', 'Dress up sexy tonight or simple but lovely?', array['👗|Sexy', '👕|Simple pero nindot'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: mag-flirt sa atubangan sa mga higala o sulod ra sa kwarto?', 'Flirt in front of friends or only in the bedroom?', array['👯|Atubangan sa higala', '🚪|Sulod sa kwarto'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: staycation sa hotel o weekend sa resort?', 'A hotel staycation or a resort weekend?', array['🏨|Hotel staycation', '🌴|Resort'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: pagtan-aw sa mga bituon nga duha o pagtan-aw og sine nga duha?', 'Stargazing for two or a movie for two?', array['⭐|Bituon (Stars)', '🍿|Sine (Movie)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: voice message nga naay bisbis o text nga naay init nga emoji?', 'A voice message with a whisper or a text with a spicy emoji?', array['🎙️|Voice message', '😏|Text nga naay emoji'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: hinay-hinay nga tease o diretso nga flirt?', 'Slow-burn teasing or direct flirting?', array['🔥|Hinay-hinay (Slow burn)', '😉|Diretso (Direct)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'romantic', 'Unsay imong pilion: halok sa kinabuntagon o halok sa tungang gabii?', 'A morning kiss or a midnight kiss?', array['🌅|Buntag (Morning)', '🌙|Tungang gabii (Midnight)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: hilot sa abaga o hilot sa tiil?', 'A shoulder massage or a foot massage?', array['💆|Abaga (Shoulders)', '🦶|Tiil (Feet)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-pili-a', 'flirty', 'Unsay imong pilion: surprise nga halok o surprise nga yakap gikan sa luyo?', 'A surprise kiss or a surprise hug from behind?', array['💋|Halok (Kiss)', '🤗|Yakap gikan sa luyo'], null, 'choice', 'spicy', 10);

  -- Init: Tinuod o Hagit 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-tinuod-hagit', 'Init: Tinuod o Hagit 🔥 (18+)', 'Truth or Dare para sa mga hamtong: flirty, tease ug kilig. Pwede ka molaktaw sa bisan unsa.', '1. Mopili og Tinuod, Hagit o Random.
2. Buhata lang kung komportable ka duha.
3. Laktawan ang bisan unsa, walay silot.
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty.', c.id, 'truth_dare', '{"emoji": "😈", "from": "#9F1239", "to": "#7C3AED"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 10, null, 20, false, 19
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang pinakaunang naughty nga hunahuna nimo bahin nako?', 'What was your very first naughty thought about me?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang labing init nga parte nako para nimo?', 'What is the sexiest thing about me to you?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Asa ang paborito nimong lugar nga mahalokan?', 'Where is your favorite place to be kissed?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Unsa ang imong labing romantiko nga fantasy nga date?', 'What is your most romantic fantasy date?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang naghimo nimo nga mamula kung ako ang naa?', 'What makes you blush when I am around?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang labing init nga kanta para nimo?', 'What is the sexiest song to you?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Unsa ang gamay nga butang nga akong mabuhat nga makapakilig nimo?', 'What little thing can I do that gives you butterflies?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang imong paborito nga sul-ob nako?', 'What is your favorite outfit on me?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Unsa ang labing naughty nga mensahe nga imong gihunahuna nga ipadala nako?', 'What is the naughtiest message you have thought of sending me?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Unsa ang labing mapangahas nga date nga gusto nimong sulayan?', 'What is the boldest date idea you want to try?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Kanus-a ka labing nakilig nako?', 'When did I give you the most kilig (butterflies)?', null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Halokan ang liog sa imong palangga sulod sa 10 segundos.', 'Kiss your partner’s neck for 10 seconds (only if you are both comfortable).', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Bisbisi ang imong palangga og usa ka naughty nga sekreto.', 'Whisper one naughty secret to your partner.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Mag-slow dance og usa ka minuto nga hugot ang gakos.', 'Slow dance for one minute, held close.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Hilotan ang abaga sa imong palangga sulod sa usa ka minuto.', 'Massage your partner’s shoulders for one minute.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Mag-pose nga daw model sa magasin ug sulayi ang imong labing init nga tan-aw.', 'Pose like a magazine model and try your smoldering look.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Isulti ang tulo ka butang nga labing gusto nimo sa imong palangga, naay tease.', 'Name three things you love most about your partner, with a little tease.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Hatagi ang imong palangga og usa ka dugay nga halok.', 'Give your partner one long kiss.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Mag-voice message og naughty nga good night ug i-play kini.', 'Record a naughty good-night voice message and play it.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Mag-eye contact og 30 segundos nga walay pagkatawa.', '30 seconds of eye contact without laughing.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Bisbisi ang imong paborito nga ngalan nga itawag nimo sa imong palangga.', 'Whisper the nickname you love calling your partner.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'romantic', 'Hugot nga yakap og usa ka minuto ug isulti ang imong gibati.', 'A tight one-minute hug while you say how you feel.', null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('init-tinuod-hagit', 'flirty', 'Pili og usa ka nindot nga parte sa imong palangga ug pasalamati kini.', 'Pick one thing you adore about your partner’s looks and compliment it.', null, null, 'dare', 'spicy', 10);

  -- Init: Kilala Ko Ka? 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-kilala-ko-ka', 'Init: Kilala Ko Ka? 🔥 (18+)', 'Naughty guessing game: ang usa motubag og tinuod, ang usa mohuna-huna. Ang bida ang mohukom.', '1. Ang bida sa round motubag og tinuod bahin sa iyang kaugalingon.
2. Ang iyang palangga mohuna-huna sa iyang tubag.
3. I-reveal ninyo; ang bida ang mohukom kung saktong tubag.
4. Saktong tubag = puntos sa naghuna-huna.
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty.', c.id, 'guess_subject', '{"emoji": "😏", "from": "#BE185D", "to": "#4C1D95"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions', 'romantic'], '{}'::jsonb, 8, null, 15, false, 20
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong paborito nga lugar nga mahalokan?', 'What is your favorite place to be kissed?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong labing init nga kanta?', 'What is your sexiest song?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong ideal nga romantiko nga gabii?', 'What is your ideal romantic night?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong pinakagusto sa akong sul-ob?', 'What do you like most that I wear?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong paborito nga nickname alang nako?', 'What is your favorite nickname for me?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong paboritong klase sa halok: dali o dugay?', 'Your favorite kind of kiss: quick or long?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang una nimong namatikdan nako nga nakapakilig nimo?', 'What did you first notice about me that gave you butterflies?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong turn-on nga kinaiya sa usa ka tawo?', 'What personality trait turns you on?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Asa nimo gusto nga mag-getaway kita nga duha ra?', 'Where would you like a romantic getaway for two?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong paborito nga oras sa adlaw para sa gakos?', 'What is your favorite time of day to cuddle?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang gusto nimo nga akong isul-ob sa atong sunod nga date?', 'What would you like me to wear on our next date?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa nga emoji ang labing naughty para nimo?', 'Which emoji is the naughtiest to you?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong labing init nga handumanan nato?', 'What is your hottest memory of us?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang labing nindot nga compliment nga imong nadawat?', 'What is the best compliment you have received?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong ideal nga date night sa balay?', 'What is your ideal date night in?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong paboritong parte sa akong pagkatawo?', 'What is your favorite thing about me physically?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang labing gusto nimo nga paagi nga mahigugma?', 'What is your favorite way to be loved?', null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kilala-ko-ka', 'init', 'Unsa ang imong gihunahuna nga buhaton nato sa atong sunod nga adlaw nga libre?', 'What do you imagine us doing on our next free day?', null, null, 'text', 'spicy', 10);

  -- Init: Kani o Kana? 🔥 (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'init-kani-kana', 'Init: Kani o Kana? 🔥 (18+)', 'Rapid-fire flirty preferences. Parehas ba ang inyong init nga lami?', '1. Duha ka kapilian, pili-a sa tago.
2. I-reveal ug tan-awa ang inyong match.
3. Mosulay og talking after each round!
🔥 18+ ONLY: Flirty and playful, never explicit. Both of you must be comfortable. Skip anything, any time, no penalty.', c.id, 'match_choice', '{"emoji": "😉", "from": "#E11D48", "to": "#F59E0B"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'bisaya', 'pinoy', 'flirty-questions'], '{}'::jsonb, 12, null, 8, false, 21
    from pairplay.game_categories c where c.slug = 'init-18';
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Dalunggan o Liog?', 'Ear or neck (kisses)?', array['👂|Dalunggan (Ear)', '😚|Liog (Neck)'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Kandila o Fairy lights?', 'Candles or fairy lights?', array['🕯️|Kandila', '✨|Fairy lights'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Slow dance o Party dance?', 'Slow dance or party dance?', array['🥰|Slow dance', '🪩|Party dance'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Bubble bath o Hot tub?', 'Bubble bath or hot tub?', array['🛁|Bubble bath', '♨️|Hot tub'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Pamahaw sa higdaanan o Romantikong hapunon?', 'Breakfast in bed or romantic dinner?', array['🥞|Pamahaw sa higdaanan', '🍷|Hapunon'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Bisbis o Text?', 'Whisper or text?', array['🗣️|Bisbis', '📱|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Yakap o Halok?', 'Hug or kiss?', array['🤗|Yakap', '😘|Halok'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Flirty sa publiko o Flirty sa balay?', 'Flirty in public or at home?', array['😏|Sa publiko', '🏠|Sa balay'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Gabii o Buntag?', 'Night or morning (for romance)?', array['🌙|Gabii', '🌅|Buntag'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Hoodie o Pajama?', 'Hoodie or pajamas?', array['🧥|Hoodie', '👯|Pajama'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Voice message o Text nga naughty?', 'Naughty voice message or naughty text?', array['🎙️|Voice message', '💬|Text'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Hilot o Gakos?', 'Massage or cuddle?', array['💆|Hilot', '🤗|Gakos'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Sweet nga tease o Bold nga tease?', 'Sweet tease or bold tease?', array['🍬|Sweet', '🌶️|Bold'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Resort o Staycation?', 'Resort or staycation?', array['🌴|Resort', '🏨|Staycation'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Hinay-hinay o Diretso?', 'Slow burn or direct?', array['🔥|Hinay-hinay', '😉|Diretso'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Mata sa mata o Kupot sa kamot?', 'Eye contact or holding hands?', array['👀|Mata sa mata', '🤝|Kupot sa kamot'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Mellow nga musika o Upbeat nga musika?', 'Mellow music or upbeat music?', array['🎷|Mellow', '🎶|Upbeat'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Sine sa sinehan o Sine sa balay?', 'Cinema date or movie at home?', array['🎬|Sinehan', '🛋️|Sa balay'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Dress up o Casual?', 'Dressed up or casual?', array['👗|Dress up', '👕|Casual'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('init-kani-kana', 'flirty', 'Sunrise gakos o Midnight gakos?', 'Sunrise cuddle or midnight cuddle?', array['🌅|Sunrise', '🌙|Midnight'], null, 'choice', 'spicy', 10);

  -- ---- challenges
  insert into pairplay.challenges (title, description, kind, points) values
    ('Padal-i og “Mingaw ko nimo”', 'Send your partner a "Mingaw ko nimo" (I miss you) message.', 'daily', 5),
    ('Isulti ang “Salamat” og tinuod', 'Thank your partner for something specific today, in Bisaya if you can.', 'daily', 5),
    ('Tulo ka rason nganong gihigugma tika', 'Write 3 reasons you love your partner (Bisaya or English).', 'daily', 10),
    ('Ipadala ang imong paborito nga litrato namo', 'Send a favorite photo of the two of you and say why you love it.', 'daily', 5),
    ('Magluto og Humba o Tinola (online)', 'Cook a Filipino dish together on a video call: humba, tinola or adobo.', 'weekly', 25),
    ('Teleserye o K-drama marathon', 'Watch an episode together in sync and share your reactions.', 'weekly', 20),
    ('Karaoke duet', 'Sing a duet over video call: a Bisaya classic or any OPM.', 'weekly', 20),
    ('Harana nga video call', 'Serenade your partner over a call. Bonus points for Bisaya songs!', 'weekly', 30),
    ('Planuha ang atong sunod nga biyahe', 'Plan a trip: Cebu, Bohol, Siargao, Davao... pick dates and a budget.', 'anytime', 25),
    ('Kamayan nga hapunon', 'Have a kamayan (eat with hands) dinner on your date night.', 'anytime', 20),
    ('Tinikling challenge', 'Learn tinikling basics together and record a short clip.', 'anytime', 20),
    ('Voice message sa Bisaya', 'Record a voice message in Bisaya, or learn 3 new Bisaya words from your partner.', 'anytime', 15);

  -- ---- daily questions
  insert into pairplay.daily_questions (question, category) values
    ('Unsa ang nakapalipay nimo karon? — What made you happy today?', 'bisaya'),
    ('Unsa ang imong paborito nga pagkaon nga akong lutoon alang nimo? — What is your favorite dish I could cook for you?', 'bisaya'),
    ('Unsay imong gipasalamatan karon? — What are you thankful for today?', 'bisaya'),
    ('Asa ta mo-adto kung naay libre nga hapunon bisan asa? — Where would we go for a free dinner anywhere?', 'bisaya'),
    ('Unsay kanta nga nagpahinumdom nimo nako? — What song reminds you of me?', 'bisaya'),
    ('Unsa ang gusto nimo nga atong sulayan karong bulana? — What do you want us to try this month?', 'bisaya'),
    ('Unsa ang nakapahimo nimo nga mingaw nako karon? — What made you miss me today?', 'bisaya'),
    ('Unsay gamay nga butang nga akong gibuhat nga nakapalipay nimo? — What is a small thing I did that made you happy?', 'bisaya'),
    ('Unsa ang imong paborito nga lugar sa Pilipinas ug ngano? — What is your favorite place in the Philippines and why?', 'bisaya'),
    ('Unsa ang imong paborito nga handumanan sa pagkabata? — What is your favorite childhood memory?', 'bisaya'),
    ('Unsa nga pagkaon ang nagpahinumdom nimo sa balay? — What food reminds you of home?', 'bisaya'),
    ('Unsay imong gipaabot ugma? — What are you looking forward to tomorrow?', 'bisaya'),
    ('Unsa ang gusto nimo nga ipadayon nato sa atong relasyon? — What should we keep doing in our relationship?', 'bisaya'),
    ('Unsa ang imong paborito nga Pinoy nga pelikula o teleserye? — What is your favorite Pinoy movie or teleserye?', 'bisaya'),
    ('Unsa ang imong labing gamay nga kalipay karong adlawa? — What is your smallest joy today?', 'bisaya'),
    ('Kinsa ang labing gipasalamatan nimo sa imong kinabuhi? — Who are you most grateful for in your life?', 'bisaya'),
    ('Unsa ang imong ideal nga Dominggo uban nako? — What is your ideal Sunday with me?', 'bisaya'),
    ('Unsay imong pinakagusto sa atong istorya? — What is your favorite thing about our story?', 'bisaya');
end
$pack$;

drop function pairplay_private.seed_q2(text, text, text, text, text[], int, text, text, int);
