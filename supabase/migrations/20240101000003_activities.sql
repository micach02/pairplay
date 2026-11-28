-- =====================================================================
-- PairPlay · Migration 3 · Couple activities
-- daily questions, challenges, love notes, memories, calendar, milestones
-- =====================================================================

-- ---------------------------------------------------------------------
-- Daily questions
-- ---------------------------------------------------------------------
create table pairplay.daily_questions (
  id            uuid primary key default gen_random_uuid(),
  question      text not null check (char_length(question) between 5 and 300),
  category      text,
  scheduled_for date unique,               -- optional: pin a question to a given day
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table pairplay.daily_responses (
  id                uuid primary key default gen_random_uuid(),
  daily_question_id uuid not null references pairplay.daily_questions (id) on delete cascade,
  couple_id         uuid not null references pairplay.couples (id) on delete cascade,
  user_id           uuid not null references pairplay.profiles (id) on delete cascade,
  question_date     date not null,
  answer            text not null check (char_length(answer) between 1 and 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (couple_id, user_id, question_date)
);
create index daily_responses_couple_idx on pairplay.daily_responses (couple_id, question_date desc);

-- ---------------------------------------------------------------------
-- Challenges
-- ---------------------------------------------------------------------
create table pairplay.challenges (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 500),
  kind        text not null default 'daily' check (kind in ('daily', 'weekly', 'anytime')),
  points      int  not null default 10 check (points between 0 and 100),
  couple_id   uuid references pairplay.couples (id) on delete cascade,   -- null = global
  created_by  uuid references pairplay.profiles (id) on delete set null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index challenges_kind_idx on pairplay.challenges (kind, is_active);
create index challenges_couple_idx on pairplay.challenges (couple_id) where couple_id is not null;

create table pairplay.challenge_completions (
  id           uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references pairplay.challenges (id) on delete cascade,
  couple_id    uuid not null references pairplay.couples (id) on delete cascade,
  user_id      uuid not null references pairplay.profiles (id) on delete cascade,
  period_key   text not null,              -- '2025-01-31' (daily) | '2025-W05' (weekly) | 'once'
  note         text check (char_length(note) <= 500),
  points       int not null default 0,
  completed_on date not null default current_date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (challenge_id, user_id, period_key)
);
create index challenge_completions_couple_idx on pairplay.challenge_completions (couple_id, completed_on desc);

-- ---------------------------------------------------------------------
-- Love notes
-- ---------------------------------------------------------------------
create table pairplay.love_notes (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references pairplay.couples (id) on delete cascade,
  sender_id   uuid not null references pairplay.profiles (id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  is_favorite boolean not null default false,
  reactions   jsonb not null default '{}'::jsonb,   -- { "<user_id>": "❤️" }
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index love_notes_couple_idx on pairplay.love_notes (couple_id, created_at desc);

-- ---------------------------------------------------------------------
-- Memories (photo timeline) + albums
-- ---------------------------------------------------------------------
create table pairplay.memory_albums (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references pairplay.couples (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  created_by uuid references pairplay.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, name)
);

create table pairplay.memories (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references pairplay.couples (id) on delete cascade,
  uploaded_by  uuid not null references pairplay.profiles (id) on delete cascade,
  album_id     uuid references pairplay.memory_albums (id) on delete set null,
  storage_path text not null unique,        -- {couple_id}/{uuid}.{ext} in the private `memories` bucket
  caption      text check (char_length(caption) <= 500),
  memory_date  date not null default current_date,
  is_favorite  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index memories_couple_idx on pairplay.memories (couple_id, memory_date desc);
create index memories_album_idx on pairplay.memories (album_id);

-- ---------------------------------------------------------------------
-- Calendar events and milestones
-- ---------------------------------------------------------------------
create table pairplay.couple_events (
  id                   uuid primary key default gen_random_uuid(),
  couple_id            uuid not null references pairplay.couples (id) on delete cascade,
  created_by           uuid references pairplay.profiles (id) on delete set null,
  title                text not null check (char_length(title) between 1 and 100),
  kind                 text not null default 'custom' check (kind in ('anniversary', 'birthday', 'special', 'custom')),
  event_date           date not null,
  repeats_yearly       boolean not null default false,
  reminder_days_before int not null default 1 check (reminder_days_before between 0 and 60),
  notes                text check (char_length(notes) <= 500),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index couple_events_couple_idx on pairplay.couple_events (couple_id, event_date);

create table pairplay.relationship_milestones (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references pairplay.couples (id) on delete cascade,
  kind        text not null,               -- e.g. 'streak_7', 'games_10', 'challenges_25'
  title       text not null,
  description text,
  icon        text,
  achieved_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (couple_id, kind)
);

do $$
declare t text;
begin
  foreach t in array array['daily_questions','daily_responses','challenges','challenge_completions','love_notes',
                           'memory_albums','memories','couple_events','relationship_milestones']
  loop
    execute format('create trigger set_updated_at before update on pairplay.%I for each row execute function pairplay.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table pairplay.daily_questions         enable row level security;
alter table pairplay.daily_responses         enable row level security;
alter table pairplay.challenges              enable row level security;
alter table pairplay.challenge_completions   enable row level security;
alter table pairplay.love_notes              enable row level security;
alter table pairplay.memory_albums           enable row level security;
alter table pairplay.memories                enable row level security;
alter table pairplay.couple_events           enable row level security;
alter table pairplay.relationship_milestones enable row level security;

-- daily questions: catalogue is readable; admins manage
create policy daily_questions_read on pairplay.daily_questions for select to authenticated using (is_active or pairplay.is_admin());
create policy daily_questions_admin on pairplay.daily_questions for all to authenticated
  using (pairplay.is_admin()) with check (pairplay.is_admin());

-- daily responses: your own; your partner's only once YOU have also answered that day
create or replace function pairplay_private.has_answered_daily(p_couple uuid, p_date date, p_user uuid)
returns boolean language sql stable security definer set search_path = pairplay as $$
  select exists (select 1 from pairplay.daily_responses
                 where couple_id = p_couple and question_date = p_date and user_id = p_user)
$$;
create policy daily_responses_select on pairplay.daily_responses for select to authenticated using (
  user_id = auth.uid()
  or (pairplay.is_couple_member(couple_id) and pairplay_private.has_answered_daily(couple_id, question_date, auth.uid()))
);
-- writes happen in submit_daily_response() (one answer per day, editable by its author)

-- challenges: global active ones + your couple's custom ones
create policy challenges_read on pairplay.challenges for select to authenticated using (
  pairplay.is_admin() or (is_active and (couple_id is null or pairplay.is_couple_member(couple_id)))
);
create policy challenges_admin on pairplay.challenges for all to authenticated
  using (pairplay.is_admin() and couple_id is null) with check (pairplay.is_admin() and couple_id is null);
create policy challenges_couple_insert on pairplay.challenges for insert to authenticated
  with check (couple_id is not null and pairplay.is_couple_member(couple_id) and created_by = auth.uid());
create policy challenges_couple_update on pairplay.challenges for update to authenticated
  using (couple_id is not null and pairplay.is_couple_member(couple_id))
  with check (couple_id is not null and pairplay.is_couple_member(couple_id));
create policy challenges_couple_delete on pairplay.challenges for delete to authenticated
  using (couple_id is not null and pairplay.is_couple_member(couple_id));

create policy completions_select on pairplay.challenge_completions for select to authenticated
  using (pairplay.is_couple_member(couple_id));
-- inserts only through complete_challenge()

-- love notes: couple members only; send through send_love_note(); sender may delete
create policy love_notes_select on pairplay.love_notes for select to authenticated using (pairplay.is_couple_member(couple_id));
create policy love_notes_delete on pairplay.love_notes for delete to authenticated
  using (pairplay.is_couple_member(couple_id) and sender_id = auth.uid());

-- albums / memories: couple members only
create policy albums_all on pairplay.memory_albums for all to authenticated
  using (pairplay.is_couple_member(couple_id))
  with check (pairplay.is_couple_member(couple_id) and created_by = auth.uid());
create policy memories_select on pairplay.memories for select to authenticated using (pairplay.is_couple_member(couple_id));
create policy memories_insert on pairplay.memories for insert to authenticated
  with check (pairplay.is_couple_member(couple_id) and uploaded_by = auth.uid()
              and storage_path like couple_id::text || '/%');
create policy memories_update on pairplay.memories for update to authenticated
  using (pairplay.is_couple_member(couple_id)) with check (pairplay.is_couple_member(couple_id));
create policy memories_delete on pairplay.memories for delete to authenticated
  using (pairplay.is_couple_member(couple_id) and uploaded_by = auth.uid());

-- events: couple members
create policy events_all on pairplay.couple_events for all to authenticated
  using (pairplay.is_couple_member(couple_id))
  with check (pairplay.is_couple_member(couple_id));

-- milestones: read-only for members (awarded by the server)
create policy milestones_select on pairplay.relationship_milestones for select to authenticated
  using (pairplay.is_couple_member(couple_id));
