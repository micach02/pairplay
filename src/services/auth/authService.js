import { db, unwrap } from '@/services/supabase/client'
import { siteUrl } from '@/utils/env'
import { AVATAR_MAX_BYTES, AVATAR_TYPES, validateImage } from '@/utils/validation'
import { cleanFacts, pickProfile } from '@/utils/profile'

export async function signUp({ email, password, displayName }) {
  const { data, error } = await db().auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${siteUrl()}/dashboard`,
    },
  })
  if (error) throw error
  // When email confirmation is enabled there is no session yet.
  return { session: data.session, needsVerification: !data.session }
}

export async function signIn({ email, password }) {
  const { data, error } = await db().auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function signOut() {
  const { error } = await db().auth.signOut()
  if (error) throw error
}

export async function sendPasswordReset(email) {
  const { error } = await db().auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/reset-password` })
  if (error) throw error
}

export async function updatePassword(password) {
  const { error } = await db().auth.updateUser({ password })
  if (error) throw error
}

export async function resendVerification(email) {
  const { error } = await db().auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${siteUrl()}/dashboard` } })
  if (error) throw error
}

// `select *` + a whitelist (pickProfile) keeps the app working before migration 12 adds the extra columns.
export async function fetchProfile(userId) {
  return pickProfile(unwrap(await db().from('profiles').select('*').eq('id', userId).single()))
}

const EDITABLE = ['display_name', 'preferred_name', 'avatar_url', 'bio', 'birthday', 'love_language', 'status_emoji', 'status_text', 'cover', 'facts']
export async function updateProfile(userId, patch) {
  const clean = Object.fromEntries(
    Object.entries(patch)
      .filter(([k]) => EDITABLE.includes(k))
      .map(([k, v]) => [k, k === 'facts' ? cleanFacts(v) : k === 'cover' ? v : typeof v === 'string' && v.trim() === '' ? null : v]),
  )
  if ('display_name' in clean && !clean.display_name) throw new Error('Display name is required')
  return pickProfile(unwrap(await db().from('profiles').update(clean).eq('id', userId).select('*').single()))
}

/** Upload to the public `avatars` bucket under the user's own folder. */
export async function uploadAvatar(userId, file) {
  const problem = validateImage(file, { maxBytes: AVATAR_MAX_BYTES, types: AVATAR_TYPES })
  if (problem) throw new Error(problem)
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/avatar-${Date.now()}.${ext}`
  const { error } = await db().storage.from('pairplay-avatars').upload(path, file, { contentType: file.type, upsert: true, cacheControl: '3600' })
  if (error) throw error
  const { data } = db().storage.from('pairplay-avatars').getPublicUrl(path)
  return data.publicUrl
}

/**
 * Permanently deletes the account via the `delete-account` Edge Function, which
 * uses the service role on the server (never in the browser).
 */
export async function deleteAccount() {
  const { error } = await db().functions.invoke('delete-account', { method: 'POST' })
  if (error) throw error
  await db().auth.signOut({ scope: 'local' }).catch(() => {})
}

export async function fetchSettings(userId) {
  return unwrap(
    await db()
      .from('user_settings')
      .select('notify_game_invites, notify_love_notes, notify_daily_question, notify_event_reminders, notify_streak, sound_effects')
      .eq('user_id', userId)
      .single(),
  )
}

export async function updateSettings(userId, patch) {
  return unwrap(await db().from('user_settings').update(patch).eq('user_id', userId).select().single())
}
