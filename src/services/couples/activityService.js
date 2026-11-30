import { db, rpc, unwrap } from '@/services/supabase/client'

// ---- Daily question --------------------------------------------------
export const fetchDailyState = () => rpc('get_daily_state')
export const submitDailyResponse = (answer) => rpc('submit_daily_response', { p_answer: answer })
export const fetchDailyHistory = (limit = 30) => rpc('get_daily_history', { p_limit: limit })
// migration 16: react to your partner's answer (emoji or null to clear) and send a gentle "waiting for you" reminder
export const reactDailyAnswer = (emoji, date = null) => rpc('react_daily_answer', { p_emoji: emoji, ...(date ? { p_date: date } : {}) })
export const nudgeDailyAnswer = () => rpc('nudge_daily_answer')

// ---- Challenges ------------------------------------------------------
export const fetchChallenges = () => rpc('get_challenges_state')
export const completeChallenge = (id, note) => rpc('complete_challenge', { p_challenge_id: id, p_note: note || null })

export async function createCustomChallenge({ coupleId, userId, title, description, kind, points }) {
  return unwrap(
    await db()
      .from('challenges')
      .insert({ couple_id: coupleId, created_by: userId, title, description: description || '', kind, points })
      .select('id')
      .single(),
  )
}
export const deleteCustomChallenge = async (id) => unwrap(await db().from('challenges').delete().eq('id', id))

// ---- Love notes ------------------------------------------------------
export async function fetchNotes(coupleId, limit = 100) {
  const rows = unwrap(
    await db()
      .from('love_notes')
      .select('*')                                   // `*` keeps this working before migration 15 adds image_path / reply_to
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false })
      .limit(limit),
  )
  return rows.reverse()
}
export const sendNote = ({ body = '', imagePath = null, replyTo = null } = {}) =>
  rpc('send_love_note', { p_body: body, ...(imagePath ? { p_image_path: imagePath } : {}), ...(replyTo ? { p_reply_to: replyTo } : {}) })
export const markNotesRead = () => rpc('mark_notes_read')
export const toggleNoteFavorite = (id) => rpc('toggle_note_favorite', { p_note_id: id })
export const reactToNote = (id, emoji) => rpc('set_note_reaction', { p_note_id: id, p_emoji: emoji })
export const deleteNote = async (id) => unwrap(await db().from('love_notes').delete().eq('id', id))

// ---- Calendar --------------------------------------------------------
export async function fetchEvents(coupleId) {
  return unwrap(
    await db()
      .from('couple_events')
      .select('id, title, kind, event_date, repeats_yearly, reminder_days_before, notes')
      .eq('couple_id', coupleId)
      .order('event_date'),
  )
}
export async function saveEvent(coupleId, userId, event) {
  const payload = {
    title: event.title,
    kind: event.kind,
    event_date: event.event_date,
    repeats_yearly: Boolean(event.repeats_yearly),
    reminder_days_before: Number(event.reminder_days_before),
    notes: event.notes || null,
  }
  if (event.id) return unwrap(await db().from('couple_events').update(payload).eq('id', event.id).select().single())
  return unwrap(await db().from('couple_events').insert({ ...payload, couple_id: coupleId, created_by: userId }).select().single())
}
export const deleteEvent = async (id) => unwrap(await db().from('couple_events').delete().eq('id', id))
export const syncReminders = () => rpc('sync_reminders')

// ---- Streak, milestones, stats ----------------------------------------
export const fetchStreak = () => rpc('get_streak')
export const refreshMilestones = () => rpc('refresh_milestones')

// ---- Bucket list (migration 14) -----------------------------------------
export const listBucketItems = () => rpc('list_bucket_items')
export const addBucketItem = (title) => rpc('add_bucket_item', { p_title: title })
export const setBucketItemDone = (id, done) => rpc('set_bucket_item_done', { p_id: id, p_done: done })
export const deleteBucketItem = (id) => rpc('delete_bucket_item', { p_id: id })

// ---- Notifications ----------------------------------------------------
export async function fetchNotifications(limit = 50) {
  return unwrap(
    await db().from('notifications').select('id, kind, title, body, link, read_at, created_at').order('created_at', { ascending: false }).limit(limit),
  )
}
export async function markNotificationRead(id) {
  unwrap(await db().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null))
}
export async function markAllNotificationsRead() {
  unwrap(await db().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null))
}
export async function deleteNotification(id) {
  unwrap(await db().from('notifications').delete().eq('id', id))
}
