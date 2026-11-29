-- =====================================================================
-- PairPlay · seed data (idempotent for a fresh database)
-- Content is inclusive, respectful and suitable for adult couples.
-- Options may carry an emoji: 'emoji|Label'.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------
insert into pairplay.game_categories (slug, name, description, icon, sort_order) values
  ('get-to-know-each-other', 'Get to Know Each Other', 'Discover the little things that make your partner, them.', '🌱', 1),
  ('love-romance',           'Love & Romance',         'Sweet, romantic moments for two.', '💕', 2),
  ('would-you-rather',       'Would You Rather',       'Tough, silly and sweet choices.', '🤔', 3),
  ('truth-or-dare',          'Truth or Dare',          'Spill a secret or take a (kind) dare.', '🎭', 4),
  ('couple-trivia',          'Couple Trivia',          'Quick-fire questions with a friendly scoreboard.', '🧩', 5),
  ('memory-lane',            'Memory Lane',            'Relive the moments that made your story.', '📸', 6),
  ('who-knows-who-better',   'Who Knows Who Better?',  'Put your knowledge of each other to the test.', '🧠', 7),
  ('deep-conversations',     'Deep Conversations',     'Slow down and really connect.', '🌊', 8),
  ('fun-challenges',         'Fun Challenges',         'Small missions that bring you closer.', '🎯', 9),
  ('date-night-games',       'Date Night Games',       'Make any evening feel like a date.', '🍷', 10),
  ('flirty-questions',       'Flirty Questions',       'A little spark never hurt anyone.', '😉', 11),
  ('this-or-that',           'This or That',           'Snap decisions, big reveals.', '⚡', 12),
  ('personality-tests',      'Personality Tests',      'Playful self-reflection, together.', '🔮', 13),
  ('future-together',        'Future Together',        'Dream out loud about what comes next.', '🚀', 14)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------
-- Games
-- ---------------------------------------------------------------------
insert into pairplay.games
  (slug, title, description, instructions, category_id, engine, theme, supported_modes, difficulty, tags, config,
   default_rounds, timer_seconds, duration_minutes, is_featured, sort_order, route)
select v.slug, v.title, v.description, v.instructions, c.id, v.engine, v.theme::jsonb, v.modes, v.difficulty, v.tags, v.config::jsonb,
       v.rounds, v.timer, v.duration, v.featured, v.sort, v.route
from (values
  ('who-knows-who-better', 'Who Knows Who Better?', 'One of you answers about themselves, the other guesses. How well do you really know each other?',
   E'Each round is about ONE of you.\n1. The star of the round answers honestly.\n2. Their partner guesses what they said.\n3. Answers stay hidden until you have both submitted.\n4. Then they are revealed together, and the star decides if the guess was right.\nCorrect guesses score points. You can skip any question, no penalty.',
   'who-knows-who-better', 'guess_subject', '{"emoji":"🧠","from":"#8B5CF6","to":"#F472B6"}', array['ldr','together'], 'easy',
   array['get-to-know-each-other','funny','romantic'], '{}', 10, null, 15, true, 1, null),
  ('would-you-rather', 'Would You Rather?', 'Pick your side secretly, then reveal and see how compatible you are.',
   E'1. A dilemma with two options appears.\n2. Each of you chooses secretly.\n3. Both choices are revealed at the same time.\n4. Matching answers score points and boost your compatibility.',
   'would-you-rather', 'match_choice', '{"emoji":"🤔","from":"#F472B6","to":"#F59E0B"}', array['ldr','together'], 'easy',
   array['flirty-questions','funny','romantic'], '{}', 12, null, 10, true, 2, null),
  ('truth-or-dare', 'Truth or Dare', 'Take turns choosing Truth or Dare. Skip anything you are not comfortable with, always free.',
   E'Take turns. On your turn choose Truth, Dare or Random.\nAnswer the truth or complete the dare, then mark it done.\nYou may skip ANY card with no penalty. Completed dares earn points.',
   'truth-or-dare', 'truth_dare', '{"emoji":"🎭","from":"#6D28D9","to":"#F472B6"}', array['ldr','together'], 'medium',
   array['flirty-questions','date-night-games','funny','romantic'], '{}', 10, null, 20, true, 3, null),
  ('couple-trivia', 'Couple Trivia', 'Race the clock on multiple-choice questions. Friendly rivalry, big laughs.',
   E'1. A question appears with four answers.\n2. Both of you answer before the timer ends.\n3. Correct answers score points.\n4. Highest score wins bragging rights.',
   'couple-trivia', 'trivia', '{"emoji":"🧩","from":"#22C55E","to":"#8B5CF6"}', array['ldr','together'], 'medium',
   array['date-night-games','funny'], '{}', 10, 20, 12, false, 4, null),
  ('memory-lane', 'Memory Lane', 'How well do you remember your story? Add your own questions for extra magic.',
   E'1. A question about your relationship appears.\n2. You both write what you remember.\n3. Answers are revealed together.\n4. If your memories match, you both score. Add custom questions from the game page.',
   'memory-lane', 'compare_judge', '{"emoji":"📸","from":"#F472B6","to":"#6D28D9"}', array['ldr','together'], 'easy',
   array['love-romance','romantic','get-to-know-each-other'], '{}', 8, null, 15, false, 5, null),
  ('this-or-that', 'This or That', 'Rapid-fire preferences. Reveal your picks and see your match percentage.',
   E'1. Two options appear.\n2. Pick the one you prefer, secretly.\n3. Reveal together and compare.\n4. Your matching percentage is shown at the end.',
   'this-or-that', 'match_choice', '{"emoji":"⚡","from":"#F59E0B","to":"#F472B6"}', array['ldr','together'], 'easy',
   array['get-to-know-each-other','funny'], '{}', 15, null, 8, true, 6, null),
  ('deep-talk', 'Deep Talk', 'Thoughtful questions to open up, then talk about them for as long as you like.',
   E'1. A conversation starter appears.\n2. Each of you writes an honest answer.\n3. Answers are revealed together.\n4. Talk about them. There are no points here, just connection. Skip anything you prefer not to answer.',
   'deep-conversations', 'open_share', '{"emoji":"🌊","from":"#6D28D9","to":"#8B5CF6"}', array['ldr','together'], 'medium',
   array['future-together','love-romance','deep','romantic'], '{}', 7, null, 25, false, 7, null),
  ('couple-challenges', 'Couple Challenges', 'Daily and weekly missions to surprise, appreciate and plan together.',
   E'Open the challenge board, pick a challenge and mark it complete when you have done it. Create your own custom challenges too.',
   'fun-challenges', 'challenges', '{"emoji":"🎯","from":"#22C55E","to":"#F472B6"}', array['ldr','together'], 'easy',
   array['date-night-games','love-romance','romantic'], '{}', 1, null, 10, false, 8, '/challenges'),
  ('guess-my-answer', 'Guess My Answer', 'You answer privately first, then your partner guesses. Turns switch each round.',
   E'1. The star of the round answers first, privately.\n2. Their partner then guesses what they wrote.\n3. Reveal! The star rules whether the guess was right.\n4. Switch roles each round.',
   'get-to-know-each-other', 'guess_subject', '{"emoji":"🎯","from":"#8B5CF6","to":"#22C55E"}', array['ldr','together'], 'easy',
   array['funny'], '{"sequential":true}', 8, null, 12, false, 9, null),
  ('love-language-quiz', 'Love Language Quiz', 'A playful self-reflection quiz inspired by the five love languages, with a side-by-side comparison.',
   E'Answer each question with what feels most true for you. Then compare your results side by side and use the conversation starters.\nThis is a fun self-reflection activity, not a psychological assessment.',
   'personality-tests', 'profile_quiz', '{"emoji":"🔮","from":"#F472B6","to":"#8B5CF6"}', array['ldr','together'], 'easy',
   array['love-romance','romantic','deep'], '{}', 12, null, 8, true, 10, null)
) as v(slug, title, description, instructions, cat, engine, theme, modes, difficulty, tags, config, rounds, timer, duration, featured, sort, route)
join pairplay.game_categories c on c.slug = v.cat;

-- ---------------------------------------------------------------------
-- Seeding helper (dropped at the end)
-- ---------------------------------------------------------------------
create or replace function pairplay_private.seed_q(
  p_game text, p_cat text, p_prompt text, p_opts text[] default null, p_correct int default null,
  p_type text default null, p_diff text default 'easy', p_points int default 10, p_tags text[] default null
) returns void language plpgsql as $$
declare v_gid uuid; v_qid uuid; v_type text; i int; v_o text; v_emoji text; v_label text;
begin
  select id into v_gid from pairplay.games where slug = p_game;
  if v_gid is null then raise exception 'unknown game %', p_game; end if;
  v_type := coalesce(p_type, case when p_opts is null then 'text' else 'choice' end);
  insert into pairplay.game_questions (game_id, category, prompt, question_type, difficulty, points)
  values (v_gid, p_cat, p_prompt, v_type, p_diff, p_points) returning id into v_qid;
  for i in 1 .. coalesce(array_length(p_opts, 1), 0) loop
    v_o := p_opts[i];
    if position('|' in v_o) > 0 then v_emoji := split_part(v_o, '|', 1); v_label := substr(v_o, position('|' in v_o) + 1);
    else v_emoji := null; v_label := v_o; end if;
    insert into pairplay.game_question_options (question_id, label, emoji, tag, position)
    values (v_qid, v_label, v_emoji, case when p_tags is null then null else p_tags[i] end, i);
  end loop;
  if p_correct is not null then
    insert into pairplay.game_question_keys (question_id, correct_option_id)
    select v_qid, id from pairplay.game_question_options where question_id = v_qid and position = p_correct;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- WOULD YOU RATHER (30)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('would-you-rather','funny','Would you rather always have to sing instead of speak, or always have to dance instead of walk?', array['🎤|Sing everything','💃|Dance everywhere']);
select pairplay_private.seed_q('would-you-rather','funny','Would you rather fight one horse-sized duck or one hundred duck-sized horses?', array['🦆|One giant duck','🐴|100 tiny horses']);
select pairplay_private.seed_q('would-you-rather','funny','Would you rather eat only pizza forever or never eat pizza again?', array['🍕|Pizza forever','🚫|No more pizza']);
select pairplay_private.seed_q('would-you-rather','funny','Would you rather talk like a pirate or like a robot for a whole day?', array['🏴‍☠️|Pirate','🤖|Robot']);
select pairplay_private.seed_q('would-you-rather','funny','Would you rather have a rewind button or a pause button for your life?', array['⏪|Rewind','⏸️|Pause']);
select pairplay_private.seed_q('would-you-rather','romantic','Would you rather have a candlelit dinner at home or a picnic under the stars?', array['🕯️|Candlelit dinner','🌌|Starlit picnic']);
select pairplay_private.seed_q('would-you-rather','romantic','Would you rather receive a handwritten love letter or a surprise serenade?', array['💌|Love letter','🎶|Serenade']);
select pairplay_private.seed_q('would-you-rather','romantic','Would you rather slow dance in the kitchen or dance wildly at a party?', array['🥰|Slow dance','🎉|Party dance']);
select pairplay_private.seed_q('would-you-rather','romantic','Would you rather relive our first date or fast-forward to our dream anniversary?', array['⏮️|Relive first date','⏭️|Dream anniversary']);
select pairplay_private.seed_q('would-you-rather','romantic','Would you rather get a surprise weekend away or a surprise party with friends?', array['🧳|Weekend away','🎈|Surprise party']);
select pairplay_private.seed_q('would-you-rather','lifestyle','Would you rather be a morning person or a night owl?', array['🌅|Morning person','🦉|Night owl']);
select pairplay_private.seed_q('would-you-rather','lifestyle','Would you rather have a cozy movie marathon at home or a night out on the town?', array['🛋️|Cozy movies','🌃|Night out']);
select pairplay_private.seed_q('would-you-rather','lifestyle','Would you rather live in a buzzing city or a quiet countryside cottage?', array['🏙️|Big city','🏡|Countryside']);
select pairplay_private.seed_q('would-you-rather','lifestyle','Would you rather cook together every night or order takeout together every night?', array['👩‍🍳|Cook together','🥡|Takeout']);
select pairplay_private.seed_q('would-you-rather','lifestyle','Would you rather always be ten minutes early or always ten minutes late?', array['⏰|Always early','🐢|Always late']);
select pairplay_private.seed_q('would-you-rather','travel','Would you rather spend a holiday at the beach or in the mountains?', array['🏖️|Beach','🏔️|Mountains']);
select pairplay_private.seed_q('would-you-rather','travel','Would you rather take a road trip with no map or follow a perfectly planned itinerary?', array['🗺️|No map','📋|Perfect plan']);
select pairplay_private.seed_q('would-you-rather','travel','Would you rather travel the world together for a year or have your dream home right now?', array['🌍|Travel the world','🏠|Dream home']);
select pairplay_private.seed_q('would-you-rather','travel','Would you rather explore ancient ruins or a futuristic neon city?', array['🏛️|Ancient ruins','🌆|Neon city']);
select pairplay_private.seed_q('would-you-rather','travel','Would you rather camp under the stars or stay in a luxury hotel?', array['⛺|Camping','🏨|Luxury hotel']);
select pairplay_private.seed_q('would-you-rather','relationship','Would you rather talk through every disagreement right away or take time to cool off first?', array['🗣️|Talk it out now','🌿|Cool off first']);
select pairplay_private.seed_q('would-you-rather','relationship','Would you rather always know what your partner is thinking or always be pleasantly surprised by them?', array['🔮|Know their thoughts','🎁|Be surprised']);
select pairplay_private.seed_q('would-you-rather','relationship','Would you rather spend every weekend together or keep one weekend a month for solo hobbies?', array['👫|Every weekend','🎨|Solo weekend']);
select pairplay_private.seed_q('would-you-rather','relationship','Would you rather hear "I love you" daily or be shown love through thoughtful actions daily?', array['💬|Hear it daily','🤲|Be shown daily']);
select pairplay_private.seed_q('would-you-rather','relationship','Would you rather plan every date yourself or have your partner plan all of them?', array['🧭|I plan','🎲|They plan']);
select pairplay_private.seed_q('would-you-rather','spicy','Would you rather share one long, slow kiss or ten little surprise kisses?', array['😘|One long kiss','💋|Ten tiny kisses'], null, null, 'spicy');
select pairplay_private.seed_q('would-you-rather','spicy','Would you rather give a massage or receive one?', array['💆|Give','🛀|Receive'], null, null, 'spicy');
select pairplay_private.seed_q('would-you-rather','spicy','Would you rather whisper something flirty in public or send a flirty text during a meeting?', array['🤫|Whisper in public','📱|Flirty text'], null, null, 'spicy');
select pairplay_private.seed_q('would-you-rather','spicy','Would you rather have breakfast in bed or a bubble bath prepared for you?', array['🥞|Breakfast in bed','🛁|Bubble bath'], null, null, 'spicy');
select pairplay_private.seed_q('would-you-rather','spicy','Would you rather steal each other''s hoodies or wear matching pajamas?', array['🧥|Steal hoodies','👯|Matching pajamas'], null, null, 'spicy');

-- ---------------------------------------------------------------------
-- DEEP TALK (30)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('deep-talk','getting-started','What is a small thing I do that makes your day better?');
select pairplay_private.seed_q('deep-talk','getting-started','What was the best part of your week so far, and why?');
select pairplay_private.seed_q('deep-talk','getting-started','What is something you have been wanting to tell me but have not found the moment?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','getting-started','Which of our shared moments do you replay in your head most often?');
select pairplay_private.seed_q('deep-talk','getting-started','What song instantly reminds you of us, and why?');
select pairplay_private.seed_q('deep-talk','emotional-connection','What makes you feel appreciated?');
select pairplay_private.seed_q('deep-talk','emotional-connection','When do you feel closest to me?');
select pairplay_private.seed_q('deep-talk','emotional-connection','What is something you wish I understood better about you?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','emotional-connection','How do you like to be comforted when you are having a hard day?');
select pairplay_private.seed_q('deep-talk','personal-growth','What is something you are proud of yourself for this year?');
select pairplay_private.seed_q('deep-talk','personal-growth','What is a habit or belief you are working on changing?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','personal-growth','How have you changed since we met?');
select pairplay_private.seed_q('deep-talk','personal-growth','What is a fear you would like to get better at facing?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','relationship-goals','What does a healthy relationship mean to you?');
select pairplay_private.seed_q('deep-talk','relationship-goals','What is something you want us to experience together?');
select pairplay_private.seed_q('deep-talk','relationship-goals','What is one tradition you would love us to create?');
select pairplay_private.seed_q('deep-talk','relationship-goals','How can we make our time together feel even more special?');
select pairplay_private.seed_q('deep-talk','dreams-ambitions','What is a dream you have never said out loud?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','dreams-ambitions','If money and time were no object, how would you spend a year?');
select pairplay_private.seed_q('deep-talk','dreams-ambitions','What would you like your ordinary Tuesday to look like in five years?');
select pairplay_private.seed_q('deep-talk','dreams-ambitions','How can I best support your goals right now?');
select pairplay_private.seed_q('deep-talk','family-future','What did you learn about love from the family you grew up in?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','family-future','What kind of home atmosphere do you want us to build?');
select pairplay_private.seed_q('deep-talk','family-future','Which values do you want to be at the center of our future?');
select pairplay_private.seed_q('deep-talk','family-future','Where would you love for us to live at some point, and why?');
select pairplay_private.seed_q('deep-talk','family-future','What do you picture us doing when we are old and grey?');
select pairplay_private.seed_q('deep-talk','trust-communication','What helps you feel safe to share difficult things with me?', null, null, null, 'medium');
select pairplay_private.seed_q('deep-talk','trust-communication','How would you like us to handle disagreements?');
select pairplay_private.seed_q('deep-talk','trust-communication','What is one thing I could do to make you feel more heard?');
select pairplay_private.seed_q('deep-talk','trust-communication','When did you feel most trusted by me?');

-- ---------------------------------------------------------------------
-- WHO KNOWS WHO BETTER (30)   (phrased to the "star" of the round)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('who-knows-who-better','food','What is your favorite food?');
select pairplay_private.seed_q('who-knows-who-better','food','What is your go-to comfort meal?');
select pairplay_private.seed_q('who-knows-who-better','food','What would you order for your last meal?');
select pairplay_private.seed_q('who-knows-who-better','food','What is your favorite dessert?');
select pairplay_private.seed_q('who-knows-who-better','food','What is one food you absolutely refuse to eat?');
select pairplay_private.seed_q('who-knows-who-better','dreams','What is your dream vacation destination?');
select pairplay_private.seed_q('who-knows-who-better','dreams','What is your dream job (if anything were possible)?');
select pairplay_private.seed_q('who-knows-who-better','dreams','What is one thing on your bucket list?');
select pairplay_private.seed_q('who-knows-who-better','dreams','Which country would you move to for a year?');
select pairplay_private.seed_q('who-knows-who-better','feelings','What makes you happy, no matter what?');
select pairplay_private.seed_q('who-knows-who-better','feelings','What is something that always makes you laugh?');
select pairplay_private.seed_q('who-knows-who-better','feelings','What is your biggest pet peeve?');
select pairplay_private.seed_q('who-knows-who-better','feelings','What is something that stresses you out more than it should?');
select pairplay_private.seed_q('who-knows-who-better','feelings','What helps you relax after a long day?');
select pairplay_private.seed_q('who-knows-who-better','favorites','What is your favorite movie?');
select pairplay_private.seed_q('who-knows-who-better','favorites','What is your favorite song right now?');
select pairplay_private.seed_q('who-knows-who-better','favorites','What is your favorite season, and why?');
select pairplay_private.seed_q('who-knows-who-better','favorites','What is your favorite childhood memory?');
select pairplay_private.seed_q('who-knows-who-better','favorites','What is your favorite thing about our relationship?');
select pairplay_private.seed_q('who-knows-who-better','habits','What is your ideal weekend?');
select pairplay_private.seed_q('who-knows-who-better','habits','What is the first thing you do when you wake up?');
select pairplay_private.seed_q('who-knows-who-better','habits','What is your most-used app on your phone?');
select pairplay_private.seed_q('who-knows-who-better','habits','What is your guilty pleasure?');
select pairplay_private.seed_q('who-knows-who-better','habits','What is the talent you wish you had?');
select pairplay_private.seed_q('who-knows-who-better','this-or-that','Which sounds like your ideal weekend?', array['🧭|Out exploring','🛋️|Cozy at home','🥂|Seeing friends','🎨|Doing a hobby']);
select pairplay_private.seed_q('who-knows-who-better','this-or-that','How do you most like to celebrate a birthday?', array['🎉|Big party','🍽️|Nice dinner','🏞️|Small adventure','🏠|Quiet day in']);
select pairplay_private.seed_q('who-knows-who-better','this-or-that','When you are stressed, you most want to:', array['🗣️|Talk about it','🎧|Be alone with music','🏃|Move your body','🍫|Eat something comforting']);
select pairplay_private.seed_q('who-knows-who-better','this-or-that','Your ideal morning drink is:', array['☕|Coffee','🍵|Tea','🥤|Something cold','💧|Just water']);
select pairplay_private.seed_q('who-knows-who-better','this-or-that','Your ideal date night energy is:', array['🍝|Restaurant','🎬|Movie night','🎳|Something active','🌇|Sunset walk']);
select pairplay_private.seed_q('who-knows-who-better','this-or-that','If you won a surprise day off, you would:', array['😴|Sleep in','🚗|Go on a day trip','🧹|Finally catch up on chores','🎮|Play all day']);

-- ---------------------------------------------------------------------
-- TRUTH OR DARE (12 truths + 12 dares)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('truth-or-dare','funny','What is the most embarrassing thing that has happened to you in public?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','funny','What is the silliest thing you have ever cried over?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','romantic','What moment made you realize you cared about me?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','romantic','What is your favorite memory of us so far?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','personal','What is something you are secretly proud of?', null, null, 'truth', 'medium', 5);
select pairplay_private.seed_q('truth-or-dare','personal','What is a childhood dream you have never told anyone?', null, null, 'truth', 'medium', 5);
select pairplay_private.seed_q('truth-or-dare','adventure','What is the most adventurous thing you would try if nobody could judge you?', null, null, 'truth', 'medium', 5);
select pairplay_private.seed_q('truth-or-dare','adventure','Where would you take me on a spontaneous trip tomorrow?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','flirty','What was your first impression of me?', null, null, 'truth', 'medium', 5);
select pairplay_private.seed_q('truth-or-dare','flirty','What is something I do that you find irresistibly attractive?', null, null, 'truth', 'spicy', 5);
select pairplay_private.seed_q('truth-or-dare','date-night','What is the perfect date night, start to finish?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','date-night','What is one new thing you would love us to try on a date?', null, null, 'truth', 'easy', 5);
select pairplay_private.seed_q('truth-or-dare','funny','Do your best impression of your partner for 20 seconds.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','funny','Make up a 4-line poem about your partner, right now.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','funny','Speak in an accent of your choice until your next turn.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','romantic','Tell your partner three things you love about them, with eye contact.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','romantic','Write a one-sentence love note and read it aloud.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','personal','Share the last photo in your camera roll and the story behind it.', null, null, 'dare', 'medium', 10);
select pairplay_private.seed_q('truth-or-dare','adventure','Do a 30-second victory dance as if you just won the lottery.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','adventure','Plan a surprise mini-adventure for the two of you this week and pick the date now.', null, null, 'dare', 'medium', 10);
select pairplay_private.seed_q('truth-or-dare','flirty','Give your partner your most charming compliment, movie-star style.', null, null, 'dare', 'medium', 10);
select pairplay_private.seed_q('truth-or-dare','flirty','Blow your partner a kiss in the most dramatic way you can.', null, null, 'dare', 'medium', 10);
select pairplay_private.seed_q('truth-or-dare','date-night','Describe your partner''s outfit like a fashion commentator.', null, null, 'dare', 'easy', 10);
select pairplay_private.seed_q('truth-or-dare','date-night','Choose a song and sway to it together for one minute.', null, null, 'dare', 'easy', 10);

-- ---------------------------------------------------------------------
-- COUPLE TRIVIA (24)  (options, correct index)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('couple-trivia','general','Which planet is known as the Red Planet?', array['Venus','Mars','Jupiter','Mercury'], 2);
select pairplay_private.seed_q('couple-trivia','general','How many hearts does an octopus have?', array['1','2','3','4'], 3);
select pairplay_private.seed_q('couple-trivia','general','What is the largest ocean on Earth?', array['Atlantic','Indian','Pacific','Arctic'], 3);
select pairplay_private.seed_q('couple-trivia','general','What is the hardest natural substance?', array['Gold','Diamond','Iron','Quartz'], 2);
select pairplay_private.seed_q('couple-trivia','relationship','Which flower is most traditionally associated with romantic love?', array['Sunflower','Tulip','Red rose','Daisy'], 3);
select pairplay_private.seed_q('couple-trivia','relationship','Which month is celebrated worldwide as the month of love, with Valentine''s Day?', array['January','February','March','April'], 2);
select pairplay_private.seed_q('couple-trivia','relationship','A 10th wedding anniversary is traditionally associated with which material?', array['Paper','Tin','Silver','Gold'], 2);
select pairplay_private.seed_q('couple-trivia','relationship','Which of these is commonly said to release "feel-good" hormones when you hug?', array['Adrenaline','Oxytocin','Insulin','Cortisol'], 2);
select pairplay_private.seed_q('couple-trivia','pop-culture','Which fictional wizard attends Hogwarts?', array['Frodo Baggins','Harry Potter','Luke Skywalker','Percy Jackson'], 2);
select pairplay_private.seed_q('couple-trivia','pop-culture','Which streaming-era show features a game of "thrones"?', array['Stranger Things','The Crown','Game of Thrones','Succession'], 3);
select pairplay_private.seed_q('couple-trivia','pop-culture','Which singer is known for the album "1989"?', array['Adele','Taylor Swift','Beyoncé','Dua Lipa'], 2);
select pairplay_private.seed_q('couple-trivia','travel','In which city would you find the Colosseum?', array['Athens','Rome','Madrid','Cairo'], 2);
select pairplay_private.seed_q('couple-trivia','travel','Which country is home to Machu Picchu?', array['Peru','Mexico','Chile','Colombia'], 1);
select pairplay_private.seed_q('couple-trivia','travel','Which city is famous for its canals and gondolas?', array['Amsterdam','Venice','Bruges','Stockholm'], 2);
select pairplay_private.seed_q('couple-trivia','travel','What is the capital of Japan?', array['Osaka','Kyoto','Tokyo','Nagoya'], 3);
select pairplay_private.seed_q('couple-trivia','food','Which country is the origin of sushi?', array['China','Thailand','Japan','Korea'], 3);
select pairplay_private.seed_q('couple-trivia','food','Which cheese is traditionally used on a Margherita pizza?', array['Cheddar','Mozzarella','Gouda','Brie'], 2);
select pairplay_private.seed_q('couple-trivia','food','Which spice is the most expensive in the world by weight?', array['Saffron','Vanilla','Cardamom','Cinnamon'], 1);
select pairplay_private.seed_q('couple-trivia','music','How many strings does a standard guitar have?', array['4','5','6','8'], 3);
select pairplay_private.seed_q('couple-trivia','music','Which instrument has 88 keys?', array['Accordion','Piano','Organ','Harp'], 2);
select pairplay_private.seed_q('couple-trivia','music','Which band sang "Bohemian Rhapsody"?', array['The Beatles','Queen','ABBA','Coldplay'], 2);
select pairplay_private.seed_q('couple-trivia','movies','Which film features the line "I''ll be back"?', array['Die Hard','The Terminator','Rocky','Alien'], 2);
select pairplay_private.seed_q('couple-trivia','movies','Which animated film features a clownfish named Nemo?', array['Finding Nemo','Moana','Shark Tale','Luca'], 1);
select pairplay_private.seed_q('couple-trivia','movies','Which romantic film is set aboard the ship RMS Titanic?', array['The Notebook','Titanic','Casablanca','Pretty Woman'], 2);

-- ---------------------------------------------------------------------
-- MEMORY LANE (20)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('memory-lane','beginnings','Where did we first meet?');
select pairplay_private.seed_q('memory-lane','beginnings','What was the first thing you noticed about me?');
select pairplay_private.seed_q('memory-lane','beginnings','What did we talk about the very first time we spoke?');
select pairplay_private.seed_q('memory-lane','beginnings','Who said "I love you" first, and where were we?');
select pairplay_private.seed_q('memory-lane','dates','What was our first date?');
select pairplay_private.seed_q('memory-lane','dates','What did we eat on our first date?');
select pairplay_private.seed_q('memory-lane','dates','What was the best date we have ever had?');
select pairplay_private.seed_q('memory-lane','dates','What was the first movie we watched together?');
select pairplay_private.seed_q('memory-lane','gifts','What was the first gift I gave you?');
select pairplay_private.seed_q('memory-lane','gifts','What is the most thoughtful gift you have received from me?');
select pairplay_private.seed_q('memory-lane','trips','What was our first trip together?');
select pairplay_private.seed_q('memory-lane','trips','What is the most unforgettable moment from one of our trips?');
select pairplay_private.seed_q('memory-lane','trips','What is the next place we both want to visit?');
select pairplay_private.seed_q('memory-lane','funny','What is one of our funniest memories?');
select pairplay_private.seed_q('memory-lane','funny','What is our silliest inside joke?');
select pairplay_private.seed_q('memory-lane','funny','What is the most embarrassing thing that happened to us as a couple?');
select pairplay_private.seed_q('memory-lane','us','What is "our song", and when did we first hear it together?');
select pairplay_private.seed_q('memory-lane','us','What was the first big challenge we got through together?');
select pairplay_private.seed_q('memory-lane','us','What is a small daily ritual that is just ours?');
select pairplay_private.seed_q('memory-lane','us','What is the moment you felt we were truly a team?');

-- ---------------------------------------------------------------------
-- THIS OR THAT (24)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('this-or-that','drinks','Coffee or tea?', array['☕|Coffee','🍵|Tea']);
select pairplay_private.seed_q('this-or-that','pets','Cats or dogs?', array['🐱|Cats','🐶|Dogs']);
select pairplay_private.seed_q('this-or-that','seasons','Summer or winter?', array['☀️|Summer','❄️|Winter']);
select pairplay_private.seed_q('this-or-that','communication','Texting or calling?', array['💬|Texting','📞|Calling']);
select pairplay_private.seed_q('this-or-that','lifestyle','Adventure or relaxation?', array['🧗|Adventure','🧘|Relaxation']);
select pairplay_private.seed_q('this-or-that','food','Sweet or savory?', array['🍰|Sweet','🧀|Savory']);
select pairplay_private.seed_q('this-or-that','lifestyle','Early bird or night owl?', array['🐦|Early bird','🦉|Night owl']);
select pairplay_private.seed_q('this-or-that','travel','Beach or city break?', array['🏖️|Beach','🏙️|City']);
select pairplay_private.seed_q('this-or-that','entertainment','Movies or series?', array['🎬|Movies','📺|Series']);
select pairplay_private.seed_q('this-or-that','entertainment','Books or podcasts?', array['📚|Books','🎧|Podcasts']);
select pairplay_private.seed_q('this-or-that','food','Cook at home or eat out?', array['🍳|Cook at home','🍽️|Eat out']);
select pairplay_private.seed_q('this-or-that','lifestyle','Plan everything or go with the flow?', array['📅|Plan it','🌊|Go with the flow']);
select pairplay_private.seed_q('this-or-that','home','Tidy or cozy-messy?', array['🧼|Tidy','🧸|Cozy-messy']);
select pairplay_private.seed_q('this-or-that','love','Surprise gifts or planned gifts?', array['🎁|Surprise','📝|Planned']);
select pairplay_private.seed_q('this-or-that','love','Cuddling on the sofa or walking hand in hand?', array['🛋️|Sofa cuddles','🚶|Hand-in-hand walk']);
select pairplay_private.seed_q('this-or-that','music','Live concert or home playlist?', array['🎤|Live concert','🎶|Home playlist']);
select pairplay_private.seed_q('this-or-that','food','Breakfast in bed or midnight snack?', array['🥐|Breakfast in bed','🌙|Midnight snack']);
select pairplay_private.seed_q('this-or-that','travel','Mountains or lake?', array['⛰️|Mountains','🏞️|Lake']);
select pairplay_private.seed_q('this-or-that','lifestyle','Dance floor or karaoke?', array['🪩|Dance floor','🎙️|Karaoke']);
select pairplay_private.seed_q('this-or-that','food','Pizza or pasta?', array['🍕|Pizza','🍝|Pasta']);
select pairplay_private.seed_q('this-or-that','communication','Say it with words or show it with actions?', array['💬|Words','🤲|Actions']);
select pairplay_private.seed_q('this-or-that','lifestyle','Sunrise or sunset?', array['🌅|Sunrise','🌇|Sunset']);
select pairplay_private.seed_q('this-or-that','entertainment','Board games or video games?', array['🎲|Board games','🎮|Video games']);
select pairplay_private.seed_q('this-or-that','home','Window seat or aisle seat?', array['🪟|Window','🚶‍♀️|Aisle']);

-- ---------------------------------------------------------------------
-- GUESS MY ANSWER (20)
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('guess-my-answer','favorites','What song would you pick for a long drive?');
select pairplay_private.seed_q('guess-my-answer','favorites','What is your all-time favorite snack?');
select pairplay_private.seed_q('guess-my-answer','favorites','What is your favorite place you have ever visited?');
select pairplay_private.seed_q('guess-my-answer','favorites','What is your favorite way to spend a rainy day?');
select pairplay_private.seed_q('guess-my-answer','favorites','Which fictional character do you relate to most?');
select pairplay_private.seed_q('guess-my-answer','quirks','What is a habit of yours that you think nobody notices?');
select pairplay_private.seed_q('guess-my-answer','quirks','What is the weirdest food combination you secretly enjoy?');
select pairplay_private.seed_q('guess-my-answer','quirks','What is something you always do before leaving the house?');
select pairplay_private.seed_q('guess-my-answer','quirks','What is your most irrational fear?');
select pairplay_private.seed_q('guess-my-answer','quirks','What is the first thing you would buy with a surprise 1,000?');
select pairplay_private.seed_q('guess-my-answer','dreams','If you could instantly master any skill, what would it be?');
select pairplay_private.seed_q('guess-my-answer','dreams','Which job would you try for one week just for fun?');
select pairplay_private.seed_q('guess-my-answer','dreams','Which historical era would you visit for a day?');
select pairplay_private.seed_q('guess-my-answer','dreams','What would you name a pet you adopted tomorrow?');
select pairplay_private.seed_q('guess-my-answer','dreams','What is one thing you want to learn this year?');
select pairplay_private.seed_q('guess-my-answer','us','What is your favorite thing we do together?');
select pairplay_private.seed_q('guess-my-answer','us','What is something I do that always makes you smile?');
select pairplay_private.seed_q('guess-my-answer','us','What do you think was the best day of our relationship so far?');
select pairplay_private.seed_q('guess-my-answer','us','What nickname would you give our future pet or home?');
select pairplay_private.seed_q('guess-my-answer','us','What is the one thing you would love for us to do more often?');

-- ---------------------------------------------------------------------
-- LOVE LANGUAGE QUIZ (12) — options tagged: words | time | gifts | acts | touch
-- A fun self-reflection tool, not a psychological assessment.
-- ---------------------------------------------------------------------
select pairplay_private.seed_q('love-language-quiz','quiz','I feel most loved when my partner…',
  array['💬|Tells me what they love about me','⏳|Gives me their full, undivided attention','🎁|Surprises me with a thoughtful gift','🛠️|Takes a task off my plate','🤗|Holds me close'], null, 'choice', 'easy', 0,
  array['words','time','gifts','acts','touch']);
select pairplay_private.seed_q('love-language-quiz','quiz','After a hard day, I would most like…',
  array['🤗|A long, warm hug','💬|Encouraging words','🛠️|Help with what is stressing me','🎁|A small comforting treat','⏳|Time together, just us'], null, 'choice', 'easy', 0,
  array['touch','words','acts','gifts','time']);
select pairplay_private.seed_q('love-language-quiz','quiz','The best way to celebrate me is with…',
  array['🎁|A carefully chosen present','💬|A heartfelt message','⏳|A whole day planned around me','🤗|Affection all day long','🛠️|Taking care of everything so I can relax'], null, 'choice', 'easy', 0,
  array['gifts','words','time','touch','acts']);
select pairplay_private.seed_q('love-language-quiz','quiz','When we are apart, I feel closest when…',
  array['⏳|We have a long, focused call','🎁|A surprise package arrives','💬|I get an unexpected sweet message','🛠️|They handle something for me from afar','🤗|We plan our next hug'], null, 'choice', 'easy', 0,
  array['time','gifts','words','acts','touch']);
select pairplay_private.seed_q('love-language-quiz','quiz','A small gesture that means a lot to me is…',
  array['🛠️|Making my coffee or fixing something','🤗|A hand on my back in passing','🎁|Remembering a favorite thing I mentioned','⏳|Putting their phone away to listen','💬|A spontaneous "I am proud of you"'], null, 'choice', 'easy', 0,
  array['acts','touch','gifts','time','words']);
select pairplay_private.seed_q('love-language-quiz','quiz','On a perfect weekend we…',
  array['⏳|Do things together, just the two of us','🤗|Stay close and cuddly','💬|Talk for hours','🛠️|Tackle a project as a team','🎁|Exchange little surprises'], null, 'choice', 'easy', 0,
  array['time','touch','words','acts','gifts']);
select pairplay_private.seed_q('love-language-quiz','quiz','I feel hurt most when…',
  array['💬|Words are harsh or missing','⏳|I do not get real time and attention','🎁|Special occasions are forgotten','🛠️|I am left to carry everything alone','🤗|There is little physical closeness'], null, 'choice', 'easy', 0,
  array['words','time','gifts','acts','touch']);
select pairplay_private.seed_q('love-language-quiz','quiz','The most romantic thing would be…',
  array['🤗|Slow dancing in the living room','🎁|A gift that shows they really know me','🛠️|Planning and handling a whole day for me','💬|A letter describing what I mean to them','⏳|A phone-free evening together'], null, 'choice', 'easy', 0,
  array['touch','gifts','acts','words','time']);
select pairplay_private.seed_q('love-language-quiz','quiz','When I want to show love, I usually…',
  array['🎁|Pick out something I know they will like','🛠️|Do something helpful without being asked','💬|Tell them how much they mean to me','🤗|Cuddle, hold hands or hug','⏳|Set aside time for just us'], null, 'choice', 'easy', 0,
  array['gifts','acts','words','touch','time']);
select pairplay_private.seed_q('love-language-quiz','quiz','Which compliment lands best?',
  array['⏳|"I love spending time with you"','💬|"You are amazing, and here is why…"','🤗|A kiss on the forehead says it all','🎁|"I saw this and thought of you"','🛠️|"Let me handle this one"'], null, 'choice', 'easy', 0,
  array['time','words','touch','gifts','acts']);
select pairplay_private.seed_q('love-language-quiz','quiz','A great daily ritual would be…',
  array['🛠️|Sharing the chores and cheering each other on','⏳|A nightly check-in with no screens','🤗|A hug hello and goodnight','💬|A morning message of encouragement','🎁|Tiny surprises left around'], null, 'choice', 'easy', 0,
  array['acts','time','touch','words','gifts']);
select pairplay_private.seed_q('love-language-quiz','quiz','I know I am cared for when…',
  array['🎁|They remember the little things I like','💬|They say it, and often','🛠️|They make my life easier','⏳|They are fully present with me','🤗|They reach for my hand'], null, 'choice', 'easy', 0,
  array['gifts','words','acts','time','touch']);

drop function pairplay_private.seed_q(text, text, text, text[], int, text, text, int, text[]);

-- ---------------------------------------------------------------------
-- COUPLE CHALLENGES (22)
-- ---------------------------------------------------------------------
insert into pairplay.challenges (title, description, kind, points) values
  ('Send a sweet message', 'Send your partner a heartfelt message out of the blue.', 'daily', 5),
  ('Share a favorite photo', 'Share a favorite photo of the two of you and say why you love it.', 'daily', 5),
  ('Three appreciations', 'Tell your partner three things you appreciate about them today.', 'daily', 10),
  ('Compliment them specifically', 'Give a compliment that is about who they are, not how they look.', 'daily', 5),
  ('Send a song', 'Send a song that reminds you of them with a one-line explanation.', 'daily', 5),
  ('Ask about their day, properly', 'Ask three follow-up questions about their day and really listen.', 'daily', 10),
  ('Gratitude moment', 'Thank your partner for something small they did recently.', 'daily', 5),
  ('Share a childhood photo', 'Send a photo from your childhood and the story behind it.', 'daily', 5),
  ('Share a favorite memory', 'Tell your partner a favorite memory of the two of you.', 'daily', 10),
  ('Make them smile', 'Send a meme, joke or silly photo that you know will make them laugh.', 'daily', 5),
  ('Plan your next date', 'Plan the details of your next date together: where, when and what.', 'weekly', 25),
  ('Recreate your first date', 'Recreate your first date as closely as you can (in person or video call).', 'weekly', 30),
  ('Record a short voice message', 'Record a short voice message telling your partner what you are looking forward to.', 'weekly', 15),
  ('Cook the same recipe together', 'Pick a recipe, cook it at the same time (or together) and compare results.', 'weekly', 25),
  ('Watch something together', 'Pick a film or show and watch it in sync, with your reactions.', 'weekly', 20),
  ('Tech-free hour', 'Spend one full hour together with no phones, no screens.', 'weekly', 20),
  ('Write a letter', 'Write a handwritten letter to your partner (and send a photo or post it).', 'anytime', 30),
  ('Create a shared playlist', 'Build a playlist of songs that mean something to both of you.', 'anytime', 20),
  ('Start a bucket list', 'Write down five things you want to do together this year.', 'anytime', 20),
  ('Learn something together', 'Pick a new skill and do a first lesson together.', 'anytime', 25),
  ('Pen a love poem', 'Write a short poem (even a silly one) for your partner.', 'anytime', 15),
  ('Stargaze together', 'Spend an evening looking at the stars together, in person or on a call.', 'anytime', 15);

-- ---------------------------------------------------------------------
-- DAILY QUESTIONS (30)
-- ---------------------------------------------------------------------
insert into pairplay.daily_questions (question, category) values
  ('What is one thing that made you smile today?', 'gratitude'),
  ('What is something small you are grateful for about us?', 'gratitude'),
  ('If we could teleport anywhere for dinner tonight, where would we go?', 'fun'),
  ('What is a song that would be perfect for our playlist?', 'fun'),
  ('What is something new you would like us to try this month?', 'future'),
  ('What was your favorite moment with me this week?', 'connection'),
  ('How are you really feeling today, in three words?', 'connection'),
  ('What is something I did recently that made you feel loved?', 'connection'),
  ('What is a dream you have been thinking about lately?', 'future'),
  ('If we had a free weekend tomorrow, how would you spend it?', 'fun'),
  ('What is one thing you would like to learn this year?', 'growth'),
  ('What is your favorite memory of our first month together?', 'memory'),
  ('What is something you admire about the way I handle challenges?', 'connection'),
  ('What small ritual would you like us to start?', 'future'),
  ('Which of our inside jokes always makes you laugh?', 'fun'),
  ('What is one thing you are looking forward to?', 'future'),
  ('What is a compliment you would love to hear more often?', 'connection'),
  ('What is a comfort food you would cook for me?', 'fun'),
  ('Describe our relationship as a movie genre. Why that one?', 'fun'),
  ('What is one thing you wish we had more time for?', 'connection'),
  ('What is the kindest thing someone did for you recently?', 'gratitude'),
  ('What do you love most about how we communicate?', 'connection'),
  ('If you could relive one day with me, which would it be?', 'memory'),
  ('What is something about your day that you have not told me yet?', 'connection'),
  ('What would make tomorrow a great day for you?', 'gratitude'),
  ('What is a place that feels like home to you, and why?', 'connection'),
  ('What is a fear or worry I can help with this week?', 'support'),
  ('What is one thing we do really well as a team?', 'growth'),
  ('Which season of life are you in right now, and what do you need in it?', 'support'),
  ('What is one thing that would make our relationship even stronger?', 'growth');
