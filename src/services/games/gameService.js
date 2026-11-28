import { db, rpc, unwrap } from '@/services/supabase/client'

const GAME_COLS =
  'id, slug, title, description, instructions, engine, thumbnail_url, theme, min_players, max_players, duration_minutes, supported_modes, difficulty, tags, config, default_rounds, timer_seconds, route, is_featured, sort_order, game_categories(id, slug, name, icon)'

export async function listCategories() {
  return unwrap(await db().from('game_categories').select('id, slug, name, description, icon, sort_order').eq('is_active', true).order('sort_order'))
}

export async function listGames() {
  const rows = unwrap(await db().from('games').select(GAME_COLS).eq('is_active', true).order('sort_order'))
  return rows.map(normalizeGame)
}

export async function getGame(slug) {
  const row = unwrap(await db().from('games').select(GAME_COLS).eq('slug', slug).eq('is_active', true).maybeSingle())
  return row ? normalizeGame(row) : null
}

function normalizeGame(g) {
  const { game_categories: category, ...rest } = g
  return { ...rest, category }
}

/** Question categories available for a game (for room settings). */
export async function listQuestionCategories(gameId) {
  const rows = unwrap(await db().from('game_questions').select('category').eq('game_id', gameId).eq('is_active', true).is('couple_id', null))
  return [...new Set(rows.map((r) => r.category).filter(Boolean))].sort()
}

// --- favourites -------------------------------------------------------
export async function listFavoriteGameIds(userId) {
  const rows = unwrap(await db().from('user_favorites').select('game_id').eq('user_id', userId).not('game_id', 'is', null))
  return rows.map((r) => r.game_id)
}

export async function setFavoriteGame(userId, gameId, on) {
  if (on) {
    const { error } = await db().from('user_favorites').insert({ user_id: userId, game_id: gameId })
    if (error && !/duplicate/i.test(error.message)) throw error
  } else {
    unwrap(await db().from('user_favorites').delete().eq('user_id', userId).eq('game_id', gameId))
  }
}

// --- custom questions (private to the couple) -------------------------
export async function listCustomQuestions(gameId, coupleId) {
  const rows = unwrap(
    await db()
      .from('game_questions')
      .select('id, prompt, question_type, category, difficulty, created_at, game_question_keys(correct_text)')
      .eq('game_id', gameId)
      .eq('couple_id', coupleId)
      .order('created_at', { ascending: false }),
  )
  return rows.map((r) => ({ ...r, answer: r.game_question_keys?.correct_text ?? r.game_question_keys?.[0]?.correct_text ?? null }))
}

export async function createCustomQuestion({ gameId, coupleId, userId, prompt, answer, type = 'text', difficulty = 'easy', category = 'custom' }) {
  const q = unwrap(
    await db()
      .from('game_questions')
      .insert({ game_id: gameId, couple_id: coupleId, created_by: userId, prompt, question_type: type, difficulty, category, points: type === 'dare' ? 10 : type === 'truth' ? 5 : 10 })
      .select('id')
      .single(),
  )
  if (answer) unwrap(await db().from('game_question_keys').insert({ question_id: q.id, correct_text: answer }))
  return q
}

export async function deleteCustomQuestion(id) {
  unwrap(await db().from('game_questions').delete().eq('id', id))
}

// --- history & stats --------------------------------------------------
export const fetchGameHistory = (limit = 12) => rpc('my_game_history', { p_limit: limit })
export const fetchActiveRooms = () => rpc('my_active_rooms')
export const fetchCoupleStats = () => rpc('get_couple_stats')

export async function reportContent({ userId, targetType, targetId, reason, details }) {
  unwrap(await db().from('reports').insert({ reporter_id: userId, target_type: targetType, target_id: targetId ?? null, reason, details: details || null }))
}
