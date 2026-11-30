import { db } from '@/services/supabase/client'
import { MEMORY_MAX_BYTES, MEMORY_TYPES, validateImage } from '@/utils/validation'
import { prepareImage } from '@/utils/image'

// Photos in love notes share the private `pairplay-memories` bucket, under <couple_id>/notes/ (see migration 15).
const BUCKET = 'pairplay-memories'
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const SIGN_SECONDS = 3600

/** Validates, shrinks big photos, uploads, and returns the storage path to hand to send_love_note. */
export async function uploadNoteImage(coupleId, file) {
  const problem = validateImage(file, { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES })
  if (problem) throw new Error(problem)
  const ready = await prepareImage(file)
  const path = `${coupleId}/notes/${crypto.randomUUID()}.${EXT[ready.type] ?? 'jpg'}`
  const { error } = await db().storage.from(BUCKET).upload(path, ready, { contentType: ready.type, upsert: false, cacheControl: '3600' })
  if (error) throw error
  return path
}

/** Short-lived signed URLs for note photos: { [path]: url }. */
export async function signNoteImages(paths) {
  if (!paths.length) return {}
  const { data, error } = await db().storage.from(BUCKET).createSignedUrls(paths, SIGN_SECONDS)
  if (error) throw error
  return Object.fromEntries(data.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]))
}

/** Best effort: the note is already gone (or never sent), so a leftover file is harmless but wasteful. */
export async function removeNoteImage(path) {
  if (!path) return
  const { error } = await db().storage.from(BUCKET).remove([path])
  if (error) console.warn('Could not remove the photo file', error.message)
}

export const SIGNED_URL_LIFETIME_MS = SIGN_SECONDS * 1000
