-- =====================================================================
-- PairPlay · Migration 2 · Games: content + multiplayer tables
-- =====================================================================

-- ---------------------------------------------------------------------
-- Content (database-driven, editable from the admin panel)
-- ---------------------------------------------------------------------
create table pairplay.game_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  description text,
  icon        text,                       -- emoji
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table pairplay.games (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  title            text not null,
  description      text not null,
  instructions     text not null default '',
  category_id      uuid references pairplay.game_categories (id) on delete set null,
  -- Which mechanics the server-side engine runs for this game.
  engine           text not null check (engine in (
                     'match_choice', 'trivia', 'guess_subject', 'compare_judge',
                     'open_share', 'truth_dare', 'profile_quiz', 'challenges')),
  thumbnail_url    text,                  -- optional image; otherwise `theme` art is rendered
  theme            jsonb not null default '{}'::jsonb,   -- { emoji, from, to }
  min_players      int  not null default 2 check (min_players >= 1),
  max_players      int  not null default 2 check (max_players >= min_players),
  duration_minutes int  not null default 10 check (duration_minutes > 0),
  supported_modes  text[] not null default array['ldr', 'together'],
  difficulty       text not null default 'easy' check (difficulty in ('easy', 'medium', 'spicy')),
  tags             text[] not null default '{}',   -- 'romantic','funny','deep' + secondary category slugs
  config           jsonb not null default '{}'::jsonb, -- { sequential: bool, ... }
  default_rounds   int  not null default 10 check (default_rounds between 1 and 50),
  timer_seconds    int  check (timer_seconds is null or timer_seconds between 5 and 300),
  route            text,                  -- set for non-room games (e.g. /challenges)
  is_featured      boolean not null default false,
  is_active        boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (supported_modes <@ array['ldr', 'together'])
);
create index games_category_idx on pairplay.games (category_id);
create index games_active_idx on pairplay.games (is_active, sort_order);

create table pairplay.game_questions (
  id            uuid primary key default gen_random_uuid(),
  game_id       uuid not null references pairplay.games (id) on delete cascade,
  category      text,                      -- sub-category (funny, romantic, travel...)
  prompt        text not null check (char_length(prompt) between 3 and 500),
  question_type text not null default 'text' check (question_type in ('choice', 'text', 'truth', 'dare')),
  difficulty    text not null default 'easy' check (difficulty in ('easy', 'medium', 'spicy')),
  points        int  not null default 10 check (points between 0 and 100),
  couple_id     uuid references pairplay.couples (id) on delete cascade,   -- null = global content
  created_by    uuid references pairplay.profiles (id) on delete set null,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index game_questions_game_idx on pairplay.game_questions (game_id, is_active);
create index game_questions_couple_idx on pairplay.game_questions (couple_id) where couple_id is not null;

create table pairplay.game_question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references pairplay.game_questions (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 200),
  emoji       text,
  tag         text,                        -- e.g. love-language category for quizzes
  position    smallint not null check (position between 1 and 8),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (question_id, position)
);

-- Correct answers are kept OUT of the options table so they can never leak
-- through a normal SELECT before the reveal. Only the server (and admins /
-- the owning couple for their custom questions) can read them.
create table pairplay.game_question_keys (
  question_id       uuid primary key references pairplay.game_questions (id) on delete cascade,
  correct_option_id uuid references pairplay.game_question_options (id) on delete set null,
  correct_text      text check (char_length(correct_text) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table pairplay.user_favorites (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references pairplay.profiles (id) on delete cascade,
  game_id     uuid references pairplay.games (id) on delete cascade,
  question_id uuid references pairplay.game_questions (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((game_id is not null)::int + (question_id is not null)::int = 1)
);
create unique index user_favorites_game_uq on pairplay.user_favorites (user_id, game_id) where game_id is not null;
create unique index user_favorites_question_uq on pairplay.user_favorites (user_id, question_id) where question_id is not null;

-- ---------------------------------------------------------------------
-- Multiplayer: rooms, players, rounds, answers, scores
-- ---------------------------------------------------------------------
create table pairplay.game_rooms (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code = upper(code)),
  game_id          uuid not null references pairplay.games (id) on delete restrict,
  host_id          uuid not null references pairplay.profiles (id) on delete cascade,
  couple_id        uuid references pairplay.couples (id) on delete set null,
  mode             text not null check (mode in ('ldr', 'together')),
  status           text not null default 'waiting'
                     check (status in ('waiting', 'in_progress', 'completed', 'abandoned', 'expired')),
  settings         jsonb not null default '{}'::jsonb,
  total_rounds     int  not null default 10 check (total_rounds between 1 and 50),
  current_round    int  not null default 0,
  expires_at       timestamptz not null,
  started_at       timestamptz,
  completed_at     timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index game_rooms_host_idx on pairplay.game_rooms (host_id, status);
create index game_rooms_couple_idx on pairplay.game_rooms (couple_id, status);
create index game_rooms_game_idx on pairplay.game_rooms (game_id);

create table pairplay.game_players (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references pairplay.game_rooms (id) on delete cascade,
  user_id       uuid references pairplay.profiles (id) on delete cascade,   -- null for the Together-mode guest
  controller_id uuid not null references pairplay.profiles (id) on delete cascade, -- who may act for this seat
  seat          smallint not null check (seat in (1, 2)),
  display_name  text not null check (char_length(display_name) between 1 and 40),
  avatar_url    text,
  is_guest      boolean not null default false,
  is_ready      boolean not null default false,
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (room_id, seat),
  check ((is_guest and user_id is null) or (not is_guest and user_id is not null))
);
create unique index game_players_room_user_uq on pairplay.game_players (room_id, user_id) where user_id is not null;
create index game_players_controller_idx on pairplay.game_players (controller_id);

create table pairplay.game_rounds (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references pairplay.game_rooms (id) on delete cascade,
  round_no          int  not null check (round_no >= 1),
  question_id       uuid references pairplay.game_questions (id) on delete set null,
  status            text not null default 'pending'
                      check (status in ('pending', 'awaiting_pick', 'active', 'revealed', 'skipped')),
  subject_player_id uuid references pairplay.game_players (id) on delete set null,  -- whose turn / whom it's about
  answer_count      int  not null default 0,
  needs_judge       boolean not null default false,
  matched           boolean,
  td_result         text check (td_result in ('completed', 'skipped')),
  started_at        timestamptz,
  deadline_at       timestamptz,
  revealed_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (room_id, round_no)
);
create index game_rounds_room_idx on pairplay.game_rounds (room_id, round_no);

create table pairplay.game_answers (
  id          uuid primary key default gen_random_uuid(),
  round_id    uuid not null references pairplay.game_rounds (id) on delete cascade,
  room_id     uuid not null references pairplay.game_rooms (id) on delete cascade,
  player_id   uuid not null references pairplay.game_players (id) on delete cascade,
  option_id   uuid references pairplay.game_question_options (id) on delete set null,
  answer_text text check (char_length(answer_text) <= 500),
  is_correct  boolean,
  points      int not null default 0,
  answered_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (round_id, player_id)           -- duplicate submissions are impossible
);
create index game_answers_room_idx on pairplay.game_answers (room_id);

create table pairplay.game_scores (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references pairplay.game_rooms (id) on delete cascade,
  player_id    uuid not null references pairplay.game_players (id) on delete cascade,
  points       int not null default 0,
  correct_count int not null default 0,
  rounds_played int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (room_id, player_id)
);

do $$
declare t text;
begin
  foreach t in array array['game_categories','games','game_questions','game_question_options','game_question_keys',
                           'user_favorites','game_rooms','game_players','game_rounds','game_answers','game_scores']
  loop
    execute format('create trigger set_updated_at before update on pairplay.%I for each row execute function pairplay.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Membership helpers for rooms
-- ---------------------------------------------------------------------
create or replace function pairplay_private.is_room_participant(p_room_id uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (select 1 from pairplay.game_rooms r where r.id = p_room_id and r.host_id = p_user)
      or exists (select 1 from pairplay.game_players p where p.room_id = p_room_id and p.controller_id = p_user)
$$;

create or replace function pairplay.is_room_player(p_room_id uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select pairplay_private.is_room_participant(p_room_id, auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table pairplay.game_categories       enable row level security;
alter table pairplay.games                 enable row level security;
alter table pairplay.game_questions        enable row level security;
alter table pairplay.game_question_options enable row level security;
alter table pairplay.game_question_keys    enable row level security;
alter table pairplay.user_favorites        enable row level security;
alter table pairplay.game_rooms            enable row level security;
alter table pairplay.game_players          enable row level security;
alter table pairplay.game_rounds           enable row level security;
alter table pairplay.game_answers          enable row level security;
alter table pairplay.game_scores           enable row level security;

-- catalogue: readable by any signed-in user; writable by admins only
create policy categories_read on pairplay.game_categories for select to authenticated using (is_active or pairplay.is_admin());
create policy categories_admin on pairplay.game_categories for all to authenticated
  using (pairplay.is_admin()) with check (pairplay.is_admin());

create policy games_read on pairplay.games for select to authenticated using (is_active or pairplay.is_admin());
create policy games_admin on pairplay.games for all to authenticated
  using (pairplay.is_admin()) with check (pairplay.is_admin());

-- questions: global active content, or your own couple's custom content
create policy questions_read on pairplay.game_questions for select to authenticated using (
  pairplay.is_admin()
  or (is_active and (couple_id is null or pairplay.is_couple_member(couple_id)))
);
create policy questions_admin on pairplay.game_questions for all to authenticated
  using (pairplay.is_admin() and couple_id is null) with check (pairplay.is_admin() and couple_id is null);
-- Couples may create / edit / remove their OWN custom questions.
create policy questions_couple_insert on pairplay.game_questions for insert to authenticated
  with check (couple_id is not null and pairplay.is_couple_member(couple_id) and created_by = auth.uid());
create policy questions_couple_update on pairplay.game_questions for update to authenticated
  using (couple_id is not null and pairplay.is_couple_member(couple_id))
  with check (couple_id is not null and pairplay.is_couple_member(couple_id));
create policy questions_couple_delete on pairplay.game_questions for delete to authenticated
  using (couple_id is not null and pairplay.is_couple_member(couple_id));

create policy options_read on pairplay.game_question_options for select to authenticated using (
  exists (select 1 from pairplay.game_questions q where q.id = question_id
          and (pairplay.is_admin() or (q.is_active and (q.couple_id is null or pairplay.is_couple_member(q.couple_id)))))
);
create policy options_admin on pairplay.game_question_options for all to authenticated using (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is null and pairplay.is_admin())
) with check (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is null and pairplay.is_admin())
);
create policy options_couple_write on pairplay.game_question_options for all to authenticated using (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is not null and pairplay.is_couple_member(q.couple_id))
) with check (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is not null and pairplay.is_couple_member(q.couple_id))
);

-- keys: admins (global content) and the owning couple (their custom content). Never anyone else.
create policy keys_admin on pairplay.game_question_keys for all to authenticated using (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is null and pairplay.is_admin())
) with check (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is null and pairplay.is_admin())
);
create policy keys_couple on pairplay.game_question_keys for all to authenticated using (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is not null and pairplay.is_couple_member(q.couple_id))
) with check (
  exists (select 1 from pairplay.game_questions q where q.id = question_id and q.couple_id is not null and pairplay.is_couple_member(q.couple_id))
);

-- favourites: strictly your own
create policy favorites_own on pairplay.user_favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- rooms / players / rounds / scores: readable by participants only, written ONLY via RPC
create policy rooms_select on pairplay.game_rooms for select to authenticated using (pairplay.is_room_player(id));
create policy players_select on pairplay.game_players for select to authenticated using (pairplay.is_room_player(room_id));
create policy rounds_select on pairplay.game_rounds for select to authenticated
  using (pairplay.is_room_player(room_id) and status <> 'pending');
create policy scores_select on pairplay.game_scores for select to authenticated using (pairplay.is_room_player(room_id));

-- answers: your own always; everyone else's only once the round is revealed
create policy answers_select on pairplay.game_answers for select to authenticated using (
  pairplay.is_room_player(room_id)
  and (
    exists (select 1 from pairplay.game_players p where p.id = player_id and p.controller_id = auth.uid())
    or exists (select 1 from pairplay.game_rounds r where r.id = round_id and r.status = 'revealed')
  )
);
