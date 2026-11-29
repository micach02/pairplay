-- =====================================================================
-- PairPlay · Migration 11 · Longer messages
--   * love notes:                 1,000 -> 5,000 characters (enough for a real letter)
--   * challenge completion notes:   500 -> 2,000 characters (e.g. a monthsary / anniversary letter)
-- Idempotent. The CHECK constraints are found by definition, not by name.
-- =====================================================================

do $limits$
declare r record;
begin
  for r in
    select c.conname, c.conrelid::regclass::text as tbl
      from pg_constraint c
     where c.contype = 'c'
       and ((c.conrelid = 'pairplay.love_notes'::regclass and pg_get_constraintdef(c.oid) ilike '%body%')
         or (c.conrelid = 'pairplay.challenge_completions'::regclass and pg_get_constraintdef(c.oid) ilike '%note%'))
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $limits$;

alter table pairplay.love_notes
  add constraint love_notes_body_length check (char_length(btrim(body)) between 1 and 5000);
alter table pairplay.challenge_completions
  add constraint challenge_completions_note_length check (note is null or char_length(note) <= 2000);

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
  if char_length(v_body) < 1 or char_length(v_body) > 5000 then raise exception 'invalid_note'; end if;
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
