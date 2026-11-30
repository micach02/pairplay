-- =====================================================================
-- PairPlay · Migration 13 · In-game chat
--   * one table, pairplay.room_messages: short text messages between the players of a room
--   * only the two players of a room can read or send (host or seated controller), enforced by RLS + RPCs
--   * messages are written only through send_room_message (length, rate limit, room state checked server-side)
--   * Together mode (one shared phone) has no chat; closed rooms (abandoned/expired) accept no new messages
--   * messages disappear with their room (ON DELETE CASCADE)
-- Additive & idempotent. Touches no existing table.
-- =====================================================================

create table if not exists pairplay.room_messages (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references pairplay.game_rooms (id) on delete cascade,
  sender_id  uuid not null references pairplay.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists room_messages_room_idx on pairplay.room_messages (room_id, created_at);

alter table pairplay.room_messages enable row level security;
drop policy if exists room_messages_select on pairplay.room_messages;
create policy room_messages_select on pairplay.room_messages for select to authenticated
  using (pairplay.is_room_player(room_id));

-- read-only for clients; the only way to write is the RPC below
revoke all on pairplay.room_messages from anon, authenticated;
grant select on pairplay.room_messages to authenticated;
grant all on pairplay.room_messages to service_role;

-- live updates: the room channel's postgres_changes on this table (RLS still applies)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table pairplay.room_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

create or replace function pairplay.send_room_message(p_room_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = pairplay, pairplay_private as $$
declare
  v_uid  uuid := auth.uid();
  v_room pairplay.game_rooms;
  v_body text := btrim(coalesce(p_body, ''));
  v_row  pairplay.room_messages;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_room from pairplay.game_rooms where id = p_room_id;
  if not found or not pairplay_private.is_room_participant(p_room_id, v_uid) then raise exception 'not_authorized'; end if;
  if v_room.mode = 'together' then raise exception 'chat_unavailable'; end if;
  if v_room.status in ('abandoned', 'expired') then raise exception 'room_closed'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 500 then raise exception 'invalid_message'; end if;
  if not pairplay_private.rate_limit_ok(v_uid, 'room_chat', 30, 60) then raise exception 'rate_limited'; end if;

  insert into pairplay.room_messages (room_id, sender_id, body) values (p_room_id, v_uid, v_body) returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'sender_id', v_row.sender_id, 'body', v_row.body, 'created_at', v_row.created_at);
end $$;

create or replace function pairplay.list_room_messages(p_room_id uuid, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = pairplay, pairplay_private as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not pairplay_private.is_room_participant(p_room_id, auth.uid()) then raise exception 'not_authorized'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'sender_id', m.sender_id, 'body', m.body, 'created_at', m.created_at) order by m.created_at, m.id)
      from (select * from pairplay.room_messages where room_id = p_room_id
             order by created_at desc, id desc limit greatest(least(coalesce(p_limit, 100), 200), 1)) m
  ), '[]'::jsonb);
end $$;

revoke execute on function pairplay.send_room_message(uuid, text), pairplay.list_room_messages(uuid, int) from public, anon;
grant execute on function pairplay.send_room_message(uuid, text), pairplay.list_room_messages(uuid, int) to authenticated;
