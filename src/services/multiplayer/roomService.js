import { db, rpc } from '@/services/supabase/client'
import { softError } from '@/utils/errors'

// Thin wrappers over the server-authoritative game functions. The browser never
// writes game tables directly and never computes scores.

export const createRoom = ({ gameId, mode, settings = {}, guestName = null }) =>
  rpc('create_room', { p_game_id: gameId, p_mode: mode, p_settings: settings, p_guest_name: guestName })

/** Joins (or re-joins) by code. Throws a human-readable Error for soft failures. */
export async function joinRoom(code) {
  const res = await rpc('join_room', { p_code: code })
  if (!res?.ok) {
    const e = new Error(softError(res?.error))
    e.code = res?.error
    throw e
  }
  return res.room_id
}

export const getRoomState = (roomId) => rpc('get_room_state', { p_room_id: roomId })
export const setReady = (roomId, ready) => rpc('set_ready', { p_room_id: roomId, p_ready: ready })
export const leaveRoom = (roomId) => rpc('leave_room', { p_room_id: roomId })
export const cancelRoom = (roomId) => rpc('cancel_room', { p_room_id: roomId })
export const startGame = (roomId) => rpc('start_game', { p_room_id: roomId })

export const submitAnswer = ({ roundId, playerId, optionId = null, text = null }) =>
  rpc('submit_answer', { p_round_id: roundId, p_player_id: playerId, p_option_id: optionId, p_text: text })
export const judgeRound = (roundId, matched) => rpc('judge_round', { p_round_id: roundId, p_matched: matched })
export const skipRound = (roundId) => rpc('skip_round', { p_round_id: roundId })
export const resolveTimeout = (roundId) => rpc('resolve_timeout', { p_round_id: roundId })
export const advanceRound = (roomId, fromRound) => rpc('advance_round', { p_room_id: roomId, p_from_round_no: fromRound })
export const truthDarePick = (roundId, kind) => rpc('td_pick', { p_round_id: roundId, p_kind: kind })
export const sendRoomMessage = (roomId, body) => rpc('send_room_message', { p_room_id: roomId, p_body: body })
export const listRoomMessages = (roomId, limit = 100) => rpc('list_room_messages', { p_room_id: roomId, p_limit: limit })
export const truthDareRespond = (roundId, action) => rpc('td_respond', { p_round_id: roundId, p_action: action })

/**
 * Opens the room's realtime channel:
 *  - postgres_changes on the game tables (the source of truth; we re-fetch the snapshot)
 *  - presence (who is online)
 *  - broadcast (ephemeral emoji reactions)
 *  - chat messages arrive as postgres_changes on room_messages (stored, so a refreshed device still has them)
 * Private channel: authorised by RLS on realtime.messages (see migration 7).
 */
export function openRoomChannel(roomId, { onChange, onPresence, onReaction, onStatus, presenceMeta }) {
  const supabase = db()
  const channel = supabase.channel(`room:${roomId}`, { config: { private: true, presence: { key: presenceMeta.userId }, broadcast: { self: true } } })

  const tables = [
    ['game_rooms', `id=eq.${roomId}`],
    ['game_players', `room_id=eq.${roomId}`],
    ['game_rounds', `room_id=eq.${roomId}`],
    ['game_scores', `room_id=eq.${roomId}`],
    ['room_messages', `room_id=eq.${roomId}`],             // in-game chat (needs migration 13; harmless without it)
  ]
  for (const [table, filter] of tables) {
    channel.on('postgres_changes', { event: '*', schema: 'pairplay', table, filter }, () => onChange?.(table))
  }
  channel.on('presence', { event: 'sync' }, () => {
    const online = Object.keys(channel.presenceState())
    onPresence?.(online)
  })
  channel.on('broadcast', { event: 'reaction' }, ({ payload }) => onReaction?.(payload))

  channel.subscribe(async (status) => {
    onStatus?.(status)
    if (status === 'SUBSCRIBED') {
      await channel.track({ userId: presenceMeta.userId, name: presenceMeta.name, at: Date.now() })
    }
  })

  return {
    sendReaction: (emoji, from) => channel.send({ type: 'broadcast', event: 'reaction', payload: { emoji, from, id: crypto.randomUUID() } }),
    close: () => supabase.removeChannel(channel),
  }
}
