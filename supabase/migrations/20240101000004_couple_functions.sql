-- =====================================================================
-- PairPlay · Migration 4 · Couple pairing RPCs
-- =====================================================================
-- Invitation / join RPCs RETURN { ok:false, error:'...' } for expected
-- failures (instead of raising) so that the rate-limit bookkeeping row is
-- committed even for failed guesses.

create or replace function pairplay.create_couple(p_name text default 'Us')
returns uuid language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if pairplay.current_couple_id() is not null then raise exception 'already_in_couple'; end if;
  insert into pairplay.couples (name, created_by, status)
  values (left(coalesce(nullif(btrim(p_name), ''), 'Us'), 60), v_uid, 'pending')
  returning id into v_id;
  insert into pairplay.couple_members (couple_id, user_id, role) values (v_id, v_uid, 'owner');
  return v_id;
end $$;

-- (Re)generate the single pending invitation for the caller's couple.
create or replace function pairplay.create_invitation()
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple pairplay.couples;
  v_code text;
  v_exp timestamptz := now() + interval '48 hours';
  v_tries int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select c.* into v_couple from pairplay.couples c where c.id = pairplay.current_couple_id() for update;
  if not found then raise exception 'not_in_couple'; end if;
  if v_couple.status <> 'pending' then raise exception 'couple_already_complete'; end if;
  if not exists (select 1 from pairplay.couple_members where couple_id = v_couple.id and user_id = v_uid and role = 'owner' and left_at is null) then
    raise exception 'not_authorized';
  end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'create_invitation', 10, 3600) then raise exception 'rate_limited'; end if;

  update pairplay.couple_invitations set status = 'revoked' where couple_id = v_couple.id and status = 'pending';
  loop
    v_code := pairplay_private.random_code(8);
    begin
      insert into pairplay.couple_invitations (couple_id, invited_by, code, expires_at)
      values (v_couple.id, v_uid, v_code, v_exp);
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries > 5 then raise; end if;
    end;
  end loop;
  return jsonb_build_object('couple_id', v_couple.id, 'code', v_code, 'expires_at', v_exp);
end $$;

create or replace function pairplay.revoke_invitation()
returns void language plpgsql security definer set search_path = pairplay as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update pairplay.couple_invitations set status = 'revoked'
   where couple_id = pairplay.current_couple_id() and status = 'pending' and invited_by = auth.uid();
end $$;

-- What the joining partner sees before confirming. Reveals only the inviter's
-- display name + avatar, and only for a currently-valid code.
create or replace function pairplay.preview_invitation(p_code text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_inv pairplay.couple_invitations;
  v_p pairplay.profiles;
  v_c pairplay.couples;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'invite_attempt', 15, 600) then
    return jsonb_build_object('valid', false, 'error', 'rate_limited');
  end if;
  select * into v_inv from pairplay.couple_invitations where code = v_code;
  if not found or v_inv.status <> 'pending' then
    return jsonb_build_object('valid', false, 'error', 'invalid_code');
  end if;
  if v_inv.expires_at < now() then
    return jsonb_build_object('valid', false, 'error', 'expired');
  end if;
  if v_inv.invited_by = v_uid then
    return jsonb_build_object('valid', false, 'error', 'own_invitation');
  end if;
  select * into v_p from pairplay.profiles where id = v_inv.invited_by;
  select * into v_c from pairplay.couples where id = v_inv.couple_id;
  return jsonb_build_object('valid', true, 'inviter_name', coalesce(nullif(v_p.preferred_name, ''), v_p.display_name),
                            'inviter_avatar', v_p.avatar_url, 'couple_name', v_c.name, 'expires_at', v_inv.expires_at);
end $$;

create or replace function pairplay.accept_invitation(p_code text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_inv pairplay.couple_invitations;
  v_couple pairplay.couples;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'invite_attempt', 15, 600) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  select * into v_inv from pairplay.couple_invitations where code = v_code for update;
  if not found or v_inv.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  if v_inv.expires_at < now() then
    update pairplay.couple_invitations set status = 'expired' where id = v_inv.id;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if v_inv.invited_by = v_uid then
    return jsonb_build_object('ok', false, 'error', 'own_invitation');
  end if;
  if pairplay.current_couple_id() is not null then
    return jsonb_build_object('ok', false, 'error', 'already_in_couple');
  end if;

  select * into v_couple from pairplay.couples where id = v_inv.couple_id for update;
  if not found or v_couple.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  if (select count(*) from pairplay.couple_members where couple_id = v_couple.id and left_at is null) >= 2 then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  begin
    insert into pairplay.couple_members (couple_id, user_id, role) values (v_couple.id, v_uid, 'partner');
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'already_in_couple');
  end;
  update pairplay.couples set status = 'active' where id = v_couple.id;
  update pairplay.couple_invitations set status = 'accepted', accepted_by = v_uid, accepted_at = now() where id = v_inv.id;

  select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
  perform pairplay_private.notify(v_inv.invited_by, 'pairing', v_name || ' joined your couple space 💞',
                             'You are now connected on PairPlay.', '/dashboard');
  return jsonb_build_object('ok', true, 'couple_id', v_couple.id);
end $$;

-- Unlink: both members leave, couple becomes 'unlinked'. Shared data is archived
-- (inaccessible through RLS) unless the caller asks for it to be erased.
create or replace function pairplay.unlink_couple(p_erase_shared boolean default false)
returns void language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := pairplay.current_couple_id();
  v_other uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_couple is null then raise exception 'not_in_couple'; end if;
  select user_id into v_other from pairplay.couple_members
   where couple_id = v_couple and user_id <> v_uid and left_at is null;

  update pairplay.couple_invitations set status = 'revoked' where couple_id = v_couple and status = 'pending';
  update pairplay.game_rooms set status = 'abandoned'
   where couple_id = v_couple and status in ('waiting', 'in_progress');
  update pairplay.couple_members set left_at = now() where couple_id = v_couple and left_at is null;
  update pairplay.couples set status = 'unlinked', unlinked_at = now() where id = v_couple;

  if p_erase_shared then
    delete from pairplay.love_notes where couple_id = v_couple;
    delete from pairplay.memories where couple_id = v_couple;
    delete from pairplay.memory_albums where couple_id = v_couple;
    delete from pairplay.daily_responses where couple_id = v_couple;
    delete from pairplay.challenge_completions where couple_id = v_couple;
    delete from pairplay.couple_events where couple_id = v_couple;
    delete from pairplay.relationship_milestones where couple_id = v_couple;
    delete from pairplay.game_questions where couple_id = v_couple;
    delete from pairplay.challenges where couple_id = v_couple;
    delete from pairplay.game_rooms where couple_id = v_couple;
  end if;

  if v_other is not null then
    select coalesce(nullif(preferred_name, ''), display_name) into v_name from pairplay.profiles where id = v_uid;
    perform pairplay_private.notify(v_other, 'pairing', v_name || ' unlinked your couple space',
                               'Your personal account and settings are unchanged. You can start a new couple space any time.', '/pair');
  end if;
end $$;

-- Called by the delete-account Edge Function (service role only) BEFORE the auth
-- user is removed, so that a partner is never left with a dangling couple.
create or replace function pairplay.admin_prepare_account_deletion(p_user uuid)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_couple uuid;
  v_paths jsonb;
begin
  select m.couple_id into v_couple from pairplay.couple_members m where m.user_id = p_user and m.left_at is null;
  select coalesce(jsonb_agg(storage_path), '[]'::jsonb) into v_paths
    from pairplay.memories where uploaded_by = p_user;
  if v_couple is not null then
    update pairplay.couple_invitations set status = 'revoked' where couple_id = v_couple and status = 'pending';
    update pairplay.game_rooms set status = 'abandoned' where couple_id = v_couple and status in ('waiting', 'in_progress');
    update pairplay.couple_members set left_at = now() where couple_id = v_couple and left_at is null;
    update pairplay.couples set status = 'unlinked', unlinked_at = now() where id = v_couple;
  end if;
  return jsonb_build_object('couple_id', v_couple, 'storage_paths', v_paths);
end $$;
revoke execute on function pairplay.admin_prepare_account_deletion(uuid) from public, anon, authenticated;
grant execute on function pairplay.admin_prepare_account_deletion(uuid) to service_role;
