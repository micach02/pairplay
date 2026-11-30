-- =====================================================================
-- PairPlay · Migration 15 · Love notes: photos and replies
--   * a note can carry ONE photo (love_notes.image_path) and may be a reply to an earlier note (reply_to)
--   * photos live in the existing PRIVATE bucket `pairplay-memories`, under `<couple_id>/notes/…`, so the existing
--     storage policies already apply: only the couple can read them, and only the uploader can delete them
--   * a note may have an empty text only when it has a photo; text is still capped at 5,000 characters
--   * send_love_note(p_body, p_image_path, p_reply_to) checks all of it server-side: the photo must sit in the
--     caller's own couple folder and really exist in storage, and a reply must point at a note of the same couple
-- Additive & idempotent. Existing notes are untouched.
-- =====================================================================

alter table pairplay.love_notes
  add column if not exists image_path text,
  add column if not exists reply_to uuid references pairplay.love_notes (id) on delete set null;

alter table pairplay.love_notes drop constraint if exists love_notes_image_path_check;
alter table pairplay.love_notes add constraint love_notes_image_path_check
  check (image_path is null or (char_length(image_path) <= 200 and image_path !~ '\.\.'));

-- the text constraint (found by definition, as in migration 11): up to 5,000 characters, empty only with a photo
do $limits$
declare r record;
begin
  for r in
    select c.conname
      from pg_constraint c
     where c.contype = 'c'
       and c.conrelid = 'pairplay.love_notes'::regclass
       and pg_get_constraintdef(c.oid) ilike '%body%'
  loop
    execute format('alter table pairplay.love_notes drop constraint %I', r.conname);
  end loop;
end $limits$;

alter table pairplay.love_notes
  add constraint love_notes_body_length
  check (char_length(btrim(body)) <= 5000 and (char_length(btrim(body)) >= 1 or image_path is not null));

create index if not exists love_notes_reply_idx on pairplay.love_notes (reply_to) where reply_to is not null;

-- the old one-argument signature would make named-argument calls ambiguous next to the new one
drop function if exists pairplay.send_love_note(text);

create or replace function pairplay.send_love_note(p_body text, p_image_path text default null, p_reply_to uuid default null)
returns uuid language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_active_couple_id();
  v_body text := btrim(coalesce(p_body, ''));
  v_image text := nullif(btrim(coalesce(p_image_path, '')), '');
  v_id uuid;
  v_partner uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception '%', case when pairplay.current_couple_id() is not null then 'partner_required' else 'not_in_couple' end; end if;
  if char_length(v_body) > 5000 or (v_image is null and char_length(v_body) < 1) then raise exception 'invalid_note'; end if;

  if v_image is not null then
    -- only a file the caller's own couple uploaded to its notes folder, and it must really be there
    if char_length(v_image) > 200 or v_image ~ '\.\.' or left(v_image, char_length(v_couple::text) + 7) <> v_couple::text || '/notes/' then
      raise exception 'invalid_image';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'pairplay-memories' and name = v_image) then
      raise exception 'invalid_image';
    end if;
  end if;

  if p_reply_to is not null and not exists (select 1 from pairplay.love_notes where id = p_reply_to and couple_id = v_couple) then
    raise exception 'not_found';
  end if;

  if not pairplay_private.rate_limit_ok(v_uid, 'send_note', 30, 60) then raise exception 'rate_limited'; end if;
  insert into pairplay.love_notes (couple_id, sender_id, body, image_path, reply_to)
  values (v_couple, v_uid, v_body, v_image, p_reply_to) returning id into v_id;

  select user_id into v_partner from pairplay.couple_members where couple_id = v_couple and user_id <> v_uid and left_at is null limit 1;
  if v_partner is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_partner, 'love_note',
                               case when v_image is not null and v_body = '' then 'New photo from ' || v_name || ' 📷' else 'New love note from ' || v_name || ' 💌' end,
                               null, '/notes',
                               'note-' || v_couple::text || '-' || floor(extract(epoch from now()) / 300)::text);
  end if;
  return v_id;
end $$;

revoke execute on function pairplay.send_love_note(text, text, uuid) from public, anon;
grant execute on function pairplay.send_love_note(text, text, uuid) to authenticated;
