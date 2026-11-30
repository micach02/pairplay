import { db, rpc, unwrap } from '@/services/supabase/client'
import { softError } from '@/utils/errors'
import { pickProfile } from '@/utils/profile'

// `profiles(*)` + the pickProfile whitelist: works before and after migration 12 (extra profile columns).
const PROFILE_COLS = '*'

/** The caller's active couple (pending or active) with both members' profiles. */
export async function fetchCouple(userId) {
  const memberships = unwrap(
    await db()
      .from('couple_members')
      .select('couple_id, role, couples!inner(*)')
      .eq('user_id', userId)
      .is('left_at', null),
  )
  const row = memberships.find((m) => m.couples && m.couples.status !== 'unlinked')
  if (!row) return null

  const members = unwrap(
    await db().from('couple_members').select(`user_id, role, joined_at, profiles(${PROFILE_COLS})`).eq('couple_id', row.couple_id).is('left_at', null),
  )
  const invitation = unwrap(
    await db()
      .from('couple_invitations')
      .select('code, expires_at')
      .eq('couple_id', row.couple_id)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .maybeSingle(),
  )
  return {
    ...row.couples,
    myRole: row.role,
    members: members.map((m) => ({ ...pickProfile(m.profiles), role: m.role, joined_at: m.joined_at })),
    invitation,
  }
}

export const createCouple = (name) => rpc('create_couple', { p_name: name })
export const createInvitation = () => rpc('create_invitation')
export const revokeInvitation = () => rpc('revoke_invitation')
export const unlinkCouple = (eraseShared = false) => rpc('unlink_couple', { p_erase_shared: eraseShared })

/** Returns the preview, or throws an Error whose message is human-readable. */
export async function previewInvitation(code) {
  const res = await rpc('preview_invitation', { p_code: code })
  if (!res?.valid) throw new Error(softError(res?.error))
  return res
}

export async function acceptInvitation(code) {
  const res = await rpc('accept_invitation', { p_code: code })
  if (!res?.ok) throw new Error(softError(res?.error))
  return res
}

export async function updateCouple(coupleId, patch) {
  const clean = {}
  if (patch.name !== undefined) clean.name = patch.name
  if (patch.anniversary !== undefined) clean.anniversary = patch.anniversary || null
  if (patch.motto !== undefined) clean.motto = patch.motto?.trim() || null          // motto + cover need migration 14
  if (patch.cover !== undefined) clean.cover = patch.cover
  return unwrap(await db().from('couples').update(clean).eq('id', coupleId).select().single())
}
