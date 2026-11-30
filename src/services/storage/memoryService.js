import { db, unwrap } from '@/services/supabase/client'
import { MEMORY_MAX_BYTES, MEMORY_TYPES, validateImage } from '@/utils/validation'

const BUCKET = 'pairplay-memories' // private bucket: files are only reachable through short-lived signed URLs

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }

export async function listAlbums(coupleId) {
  return unwrap(await db().from('memory_albums').select('id, name, created_by').eq('couple_id', coupleId).order('name'))
}
export async function createAlbum(coupleId, userId, name) {
  return unwrap(await db().from('memory_albums').insert({ couple_id: coupleId, created_by: userId, name }).select('id, name, created_by').single())
}
export async function renameAlbum(id, name) {
  return unwrap(await db().from('memory_albums').update({ name }).eq('id', id).select('id, name, created_by').single())
}
/** Photos in the album are kept (their album simply becomes "none"). */
export async function deleteAlbum(id) {
  unwrap(await db().from('memory_albums').delete().eq('id', id))
}

/** Memories (newest first) with fresh signed URLs (valid 1 hour). */
export async function listMemories(coupleId) {
  const rows = unwrap(
    await db()
      .from('memories')
      .select('id, uploaded_by, album_id, storage_path, caption, memory_date, is_favorite, created_at')
      .eq('couple_id', coupleId)
      .order('memory_date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
  if (!rows.length) return []
  const { data: signed, error } = await db().storage.from(BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 3600)
  if (error) throw error
  const urlByPath = Object.fromEntries(signed.map((s) => [s.path, s.signedUrl]))
  return rows.map((r) => ({ ...r, url: urlByPath[r.storage_path] || null }))
}

export async function uploadMemory({ coupleId, userId, file, caption, memoryDate, albumId }) {
  const problem = validateImage(file, { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES })
  if (problem) throw new Error(problem)
  const path = `${coupleId}/${crypto.randomUUID()}.${EXT[file.type]}`
  const { error: upErr } = await db().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' })
  if (upErr) throw upErr
  const { data, error } = await db()
    .from('memories')
    .insert({ couple_id: coupleId, uploaded_by: userId, storage_path: path, caption: caption || null, memory_date: memoryDate, album_id: albumId || null })
    .select('id')
    .single()
  if (error) {
    await db().storage.from(BUCKET).remove([path]) // don't leave orphan files behind
    throw error
  }
  return data
}

export async function updateMemory(id, patch) {
  const allowed = ['caption', 'memory_date', 'album_id', 'is_favorite']
  const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)))
  return unwrap(await db().from('memories').update(clean).eq('id', id).select().single())
}

export async function deleteMemory(memory) {
  unwrap(await db().from('memories').delete().eq('id', memory.id))
  const { error } = await db().storage.from(BUCKET).remove([memory.storage_path])
  if (error) console.warn('Storage cleanup failed', error.message)
}

/** Used before unlinking with "erase shared data": removes every file the couple stored. */
export async function eraseAllMemoryFiles(coupleId) {
  const rows = unwrap(await db().from('memories').select('storage_path').eq('couple_id', coupleId))
  const paths = rows.map((r) => r.storage_path)
  // photos sent in love notes live in the same bucket (migration 15); skip quietly where the column does not exist yet
  const noteRows = await db().from('love_notes').select('image_path').eq('couple_id', coupleId).not('image_path', 'is', null)
  if (!noteRows.error) paths.push(...noteRows.data.map((r) => r.image_path))
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db().storage.from(BUCKET).remove(paths.slice(i, i + 100))
    if (error) throw error
  }
}
