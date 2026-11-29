-- =====================================================================
-- PairPlay · Migration 10 · Intimacy games (adults only, 18+)
-- Five games that talk openly about desire and sex, always consent-first and skippable.
-- They carry the 'naughty' tag (so every 18+ protection applies: hidden until opted in, consent
-- checkbox, never in "Quick game") plus 'explicit'. Additive & idempotent.
-- =====================================================================

insert into pairplay.game_categories (slug, name, description, icon, sort_order) values
  ('intimacy-18', 'Intimacy 🌶️ (18+)', 'Adults-only and open about desire and sex. Consent first: skip or stop anything, any time.', '🌶️', 17)
on conflict (slug) do nothing;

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
  if exists (select 1 from pairplay.games where slug = 'intimacy-desire-menu') then
    raise notice 'PairPlay intimacy games already installed, skipping.';
    return;
  end if;

  -- Desire Menu: Yes, Maybe, No 🌶️ (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'intimacy-desire-menu', 'Desire Menu: Yes, Maybe, No 🌶️ (18+)', 'A traffic-light menu of ideas. Each of you answers privately: yes, maybe or no. Then see where you match and what is worth talking about.', '1. An idea appears.
2. Each of you picks privately: Yes, Maybe or Not for me.
3. Reveal together. Matching picks score; different picks are a conversation, not a problem.
4. A "no" is a full answer and is always respected.
🌶️ 18+ ONLY: This game talks openly about sex and desire. Play only if you are both adults and both want to. Everything is optional: say "skip" or stop at any time, no explanation needed. What you share stays between the two of you.', c.id, 'match_choice', '{"emoji": "🚦", "from": "#9F1239", "to": "#6D28D9"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'explicit', 'intimacy', 'spicy-questions'], '{}'::jsonb, 15, null, 20, false, 22
    from pairplay.game_categories c where c.slug = 'intimacy-18';
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'A long, unhurried make-out session with no pressure to go further.', 'Green = yes, yellow = maybe (let us talk), red = not for me. A "no" never needs an explanation.', array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'A full-body massage with warm oil, taking our time.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'Showering or bathing together.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'Sleeping with no clothes on, skin to skin.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'A lazy day in bed with no phones and no plans.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'Cuddles, snacks and a long talk afterwards.', 'Caring for each other after intimacy is often called aftercare.', array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'slow and sensual', 'Reading something romantic or erotic aloud to each other.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'Teasing each other with light touch, a feather, or something cool like ice.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'Slow, long foreplay before anything else.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'A slow dance or striptease just for your partner.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'Wearing lingerie or something special you know your partner loves.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'Teasing all day with messages, then following through at night.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'teasing', 'Delaying the finish on purpose to make it more intense.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Having sex with the lights on.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Making love in the morning.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Trying a new position tonight.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Dirty talk: saying out loud what you want and like.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Telling each other exactly what feels good while it is happening.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Giving or receiving oral sex.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Having sex somewhere new in the house.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'A quickie before we leave the house.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'in the moment', 'Taking turns: one of you only receives for a while, no rushing, no keeping score.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Using a blindfold.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Being lightly tied up with a soft scarf, with a safe word that stops everything at once.', 'A safe word is a word you both agree on that means stop right now, no questions asked.', array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Role-play: pretending to be strangers meeting for the first time.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Trying a toy together.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Watching something erotic together.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'One of us takes the lead for the whole night.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'playful', 'Writing our own yes, maybe, no list on paper and comparing it.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'distance and tech', 'A private video call just for the two of us, clothes optional.', 'Only if you are both comfortable, alone and sure nothing is recorded or saved.', array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'distance and tech', 'A voice-only call where we just talk each other through the evening.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'distance and tech', 'Sending intimate photos or voice notes that only ever stay between us.', 'Never save, forward or screenshot anything without clear permission from the sender.', array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'together', 'A night away, just for us, planned around intimacy.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'together', 'Agreeing on a safe word we can use any time, for anything.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-desire-menu', 'together', 'Trying something neither of us has tried, after talking it through calmly first.', null, array['💚|Yes please', '💛|Maybe, let us talk', '🛑|Not for me'], null, 'choice', 'medium', 10);

  -- Tonight's Mood: This or That 🌶️ (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'intimacy-this-or-that', 'Tonight''s Mood: This or That 🌶️ (18+)', 'Rapid-fire bedroom preferences. Learn how alike (or deliciously different) your tastes are.', '1. Two options appear. Pick secretly.
2. Reveal together and compare.
3. Talk about the answers after each round.
🌶️ 18+ ONLY: This game talks openly about sex and desire. Play only if you are both adults and both want to. Everything is optional: say "skip" or stop at any time, no explanation needed. What you share stays between the two of you.', c.id, 'match_choice', '{"emoji": "🌙", "from": "#BE123C", "to": "#4C1D95"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'explicit', 'intimacy', 'spicy-questions'], '{}'::jsonb, 15, null, 10, false, 23
    from pairplay.game_categories c where c.slug = 'intimacy-18';
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Lights on or lights off?', null, array['💡|Lights on', '🌑|Lights off'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Candles or fairy lights?', null, array['🕯️|Candles', '✨|Fairy lights'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Slow and sensual or hot and intense?', null, array['🐢|Slow and sensual', '🔥|Hot and intense'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Morning or midnight?', null, array['🌅|Morning', '🌙|Midnight'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'A quickie or taking all night?', null, array['⚡|Quickie', '🕰️|All night'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Music on or just the two of us?', null, array['🎶|Music', '🤫|Quiet'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Bed or somewhere unexpected?', null, array['🛏️|Bed', '🛋️|Somewhere new'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'start', 'Start with a massage or start with kissing?', null, array['💆|Massage', '💋|Kissing'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'start', 'Kisses on the neck or on the lips first?', null, array['😚|Neck', '💋|Lips'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'start', 'Teasing all day or a surprise at night?', null, array['😏|Tease all day', '🎁|Night surprise'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'start', 'Texting something spicy or leaving a note?', null, array['📱|Text', '💌|Note'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'start', 'I make the first move or you make the first move?', null, array['🧭|I do', '💞|You do'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Taking the lead or letting my partner lead?', null, array['🧭|Take the lead', '🫶|Be led'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Gentle or a little rough (always agreed first)?', 'Anything rougher than gentle is only ever done when both have said yes and a safe word is in place.', array['🪶|Gentle', '🔥|Passionate'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Whispering or talking dirty out loud?', null, array['🤫|Whisper', '🗣️|Out loud'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Blindfold on or eyes wide open?', null, array['🙈|Blindfold', '👀|Eyes open'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Lingerie or nothing at all?', null, array['👙|Lingerie', '💫|Nothing at all'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'style', 'Shower together or bath together?', null, array['🚿|Shower', '🛁|Bath'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'after', 'Cuddles or snacks afterwards?', null, array['🤗|Cuddles', '🍫|Snacks'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'after', 'Sleep right after, or talk for hours?', null, array['😴|Sleep', '🗣️|Talk'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'distance', 'Video call or voice call for a spicy long-distance night?', null, array['📹|Video call', '📞|Voice call'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'distance', 'A spicy voice note or a spicy photo (only ever for us)?', null, array['🎙️|Voice note', '📸|Photo'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Roleplay or just being ourselves?', null, array['🎭|Roleplay', '💞|Just us'], null, 'choice', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-this-or-that', 'mood', 'Planned romantic night or spontaneous?', null, array['📅|Planned', '🎲|Spontaneous'], null, 'choice', 'spicy', 10);

  -- After Dark: Truth or Dare 🌶️ (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'intimacy-truth-dare', 'After Dark: Truth or Dare 🌶️ (18+)', 'Honest truths and sensual dares for couples who want to get closer. Skip anything, always free.', '1. Choose Truth, Dare or Random.
2. Only do what you both want to do.
3. Skipping is always free and never questioned.
🌶️ 18+ ONLY: This game talks openly about sex and desire. Play only if you are both adults and both want to. Everything is optional: say "skip" or stop at any time, no explanation needed. What you share stays between the two of you.', c.id, 'truth_dare', '{"emoji": "😈", "from": "#9F1239", "to": "#581C87"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'explicit', 'intimacy', 'spicy-questions'], '{}'::jsonb, 12, null, 25, false, 24
    from pairplay.game_categories c where c.slug = 'intimacy-18';
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'When did you feel most desired by me?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'Where on your body do you most love being touched or kissed?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'What is something you have always wanted to try in bed but never said?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'What outfit of mine turns you on the most?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'What is the sexiest thing I have ever said to you?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'Which of my habits or moves drives you wild?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'desire', 'What is a fantasy about just the two of us that you have thought about?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'memories', 'Which night together do you replay in your mind the most, and why?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'memories', 'What was your very first thought when we first kissed?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'memories', 'What is the most memorable place we have been intimate?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'What is one thing that makes you shy about intimacy with me?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'What is one thing you wish I did more of in bed?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'What do you need to feel relaxed and in the mood?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'What is one thing you wish we talked about more when it comes to sex?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'Slow and teasing, or intense? What does tonight call for?', null, null, null, 'truth', 'spicy', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'honest', 'What song makes you think of us being close?', null, null, null, 'truth', 'medium', 5);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Kiss your partner slowly for one full minute.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Give a 3-minute massage wherever your partner chooses.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Trace your partner''s body with your fingertips for one minute, and ask where they like it most.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Kiss five different spots, and let your partner guess where you will go next.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Blindfold your partner with a scarf and tease with the lightest touch for two minutes (they can stop you any time).', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Skin-to-skin cuddle (clothes off from the waist up, only if you both say yes) for two minutes.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'touch', 'Feed your partner something small with your fingers, slowly.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'words', 'Whisper in detail something you want to do with your partner later tonight.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'words', 'Tell your partner three things you love about their body, with a little tease.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'words', 'Describe your favorite night together in as much sweet detail as you like.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'words', 'Say what you want to happen next. Your partner answers yes, maybe later, or not now.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'words', 'Record a flirty voice message in your sexiest voice, then play it out loud.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'play', 'Give your partner a slow, sexy dance.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'play', 'Take off one piece of your partner''s clothing, slowly, but only if they say yes.', null, null, null, 'dare', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'play', 'Make out like it is your very first date.', null, null, null, 'dare', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-truth-dare', 'play', 'Pick a spot on your own body and invite your partner to kiss it.', null, null, null, 'dare', 'spicy', 10);

  -- Know My Desires: Guess Me 🌶️ (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'intimacy-guess-me', 'Know My Desires: Guess Me 🌶️ (18+)', 'One of you answers honestly about desire; the other guesses. How well do you really know what turns your partner on?', '1. The star of the round answers honestly about themselves.
2. Their partner guesses.
3. Reveal together; the star decides if the guess was right.
4. Right guesses score points. The real prize is learning something new.
🌶️ 18+ ONLY: This game talks openly about sex and desire. Play only if you are both adults and both want to. Everything is optional: say "skip" or stop at any time, no explanation needed. What you share stays between the two of you.', c.id, 'guess_subject', '{"emoji": "🔮", "from": "#BE185D", "to": "#4C1D95"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'explicit', 'intimacy', 'spicy-questions'], '{}'::jsonb, 10, null, 20, false, 25
    from pairplay.game_categories c where c.slug = 'intimacy-18';
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What is my favorite place to be kissed?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What is my favorite way to be touched?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What is the most turning-on thing you can say to me?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What small thing do you do during the day that turns me on?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'Which of your outfits do I find the sexiest on you?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What part of your body do I love most?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'turn-ons', 'What is something that instantly puts me in the mood?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'How do I like to start things: words, touch or a look?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'What time of day am I most in the mood?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'Lights on, lights off, or candles?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'What music do I want playing?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'Slow and sensual or fast and intense, which would I pick on a normal night?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'how i like it', 'What do I need afterwards: cuddles, snacks, sleep or a talk?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'fantasy', 'Where outside the bedroom would I most like to be intimate with you?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'fantasy', 'What is one thing I would like to try with you someday?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'fantasy', 'What is the most romantic setting that turns me on?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'fantasy', 'What is my favorite memory of us being intimate?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'boundaries', 'What is my biggest turn-off?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'boundaries', 'What do I need to feel completely safe and comfortable with you?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-guess-me', 'boundaries', 'What is the nickname I love hearing you whisper?', null, null, null, 'text', 'medium', 10);

  -- After Dark Talk: Closer 🌶️ (18+)
  insert into pairplay.games (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, duration_minutes, is_featured, sort_order)
  select 'intimacy-after-dark-talk', 'After Dark Talk: Closer 🌶️ (18+)', 'Honest, warm conversations about intimacy: what you want, what you need, and how to feel closer. Great for opening up about things that are hard to say.', '1. A question appears for both of you.
2. Take turns answering out loud, or type it.
3. No judgement. Listen first, ask gently, thank each other for being honest.
4. Skip any question.
🌶️ 18+ ONLY: This game talks openly about sex and desire. Play only if you are both adults and both want to. Everything is optional: say "skip" or stop at any time, no explanation needed. What you share stays between the two of you.', c.id, 'open_share', '{"emoji": "🕯️", "from": "#7C2D12", "to": "#6D28D9"}'::jsonb, array['ldr','together'], 'spicy', array['naughty', 'explicit', 'intimacy', 'deep-talk', 'spicy-questions'], '{}'::jsonb, 10, null, 30, false, 26
    from pairplay.game_categories c where c.slug = 'intimacy-18';
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'feeling wanted', 'What makes you feel most wanted by me?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'feeling wanted', 'What is one thing I could say or do more often that turns you on?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'feeling wanted', 'What are three things you love about how we are together intimately?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'communication', 'How do you like to start things, and how do you like me to start them?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'communication', 'What does "yes" look and sound like for you? How do you say "slow down" or "stop"?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'communication', 'Is there something you are nervous to ask me for?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'communication', 'What do you wish I knew about your body?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'communication', 'What is a boundary you want me to always respect?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'needs', 'What helps you relax and get in the mood?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'needs', 'When stress, tiredness or body worries get in the way, how can I help?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'needs', 'What do you need afterwards to feel close and cared for?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'needs', 'What do we each need to feel safe and comfortable: protection, privacy, timing?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'exploring', 'What is a fantasy you are curious about, and how could we explore it in a way that feels safe for both of us?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'exploring', 'What would a perfect night of intimacy look like for you, start to finish?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'exploring', 'How do you feel about trying new things together? What pace feels right?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'exploring', 'Which of our intimate memories do you replay the most?', null, null, null, 'text', 'spicy', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'growing', 'What is something you were taught about sex growing up that you want to unlearn?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'growing', 'What did you learn about your own desires this past year?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'closeness', 'How can we keep the spark alive when we are busy or far apart?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'closeness', 'How can we make long-distance intimacy feel close: calls, voice notes, surprises?', null, null, null, 'text', 'medium', 10);
  perform pairplay_private.seed_q2('intimacy-after-dark-talk', 'closeness', 'What is one promise you want to make about how we treat each other when it comes to intimacy?', null, null, null, 'text', 'medium', 10);

end
$pack$;

drop function pairplay_private.seed_q2(text, text, text, text, text[], int, text, text, int);
