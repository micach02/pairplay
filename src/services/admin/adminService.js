import { db, rpc, unwrap } from '@/services/supabase/client'

// Every call here is protected by RLS (`is_admin()`), not by hiding the UI.

export const fetchAdminStats = () => rpc('admin_stats')

// ---- games & categories ------------------------------------------------
export async function adminListGames() {
  return unwrap(await db().from('games').select('id, slug, title, description, engine, is_active, is_featured, duration_minutes, difficulty, category_id, sort_order').order('sort_order'))
}
export async function adminUpdateGame(id, patch) {
  const allowed = ['title', 'description', 'instructions', 'is_active', 'is_featured', 'duration_minutes', 'difficulty', 'category_id', 'sort_order', 'default_rounds']
  const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)))
  return unwrap(await db().from('games').update(clean).eq('id', id).select().single())
}
export async function adminListCategories() {
  return unwrap(await db().from('game_categories').select('id, slug, name, description, icon, sort_order, is_active').order('sort_order'))
}
export async function adminSaveCategory(cat) {
  const payload = { slug: cat.slug, name: cat.name, description: cat.description || null, icon: cat.icon || null, sort_order: Number(cat.sort_order) || 0, is_active: cat.is_active ?? true }
  if (cat.id) return unwrap(await db().from('game_categories').update(payload).eq('id', cat.id).select().single())
  return unwrap(await db().from('game_categories').insert(payload).select().single())
}
export const adminDeleteCategory = async (id) => unwrap(await db().from('game_categories').delete().eq('id', id))

// ---- questions ----------------------------------------------------------
export async function adminListQuestions({ gameId, search = '', limit = 200 }) {
  let q = db()
    .from('game_questions')
    .select('id, game_id, category, prompt, hint, question_type, difficulty, points, is_active, game_question_options(id, label, emoji, tag, position), game_question_keys(correct_option_id, correct_text)')
    .is('couple_id', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (gameId) q = q.eq('game_id', gameId)
  if (search.trim()) q = q.ilike('prompt', `%${search.trim().replace(/[%,]/g, '')}%`)
  return unwrap(await q)
}

/** Create or update a question together with its options and correct answer. */
export async function adminSaveQuestion(question) {
  const base = {
    game_id: question.game_id,
    category: question.category || null,
    prompt: question.prompt,
    hint: question.hint?.trim() || null,
    question_type: question.question_type,
    difficulty: question.difficulty,
    points: Number(question.points) || 0,
    is_active: question.is_active ?? true,
  }
  let id = question.id
  if (id) unwrap(await db().from('game_questions').update(base).eq('id', id))
  else id = unwrap(await db().from('game_questions').insert(base).select('id').single()).id

  if (question.question_type === 'choice') {
    unwrap(await db().from('game_question_options').delete().eq('question_id', id))
    const options = (question.options || []).filter((o) => o.label?.trim()).map((o, i) => ({ question_id: id, label: o.label.trim(), emoji: o.emoji || null, tag: o.tag || null, position: i + 1 }))
    const inserted = options.length ? unwrap(await db().from('game_question_options').insert(options).select('id, position')) : []
    unwrap(await db().from('game_question_keys').delete().eq('question_id', id))
    const correctPos = question.correct_index != null && question.correct_index >= 0 ? question.correct_index + 1 : null
    const correct = inserted.find((o) => o.position === correctPos)
    if (correct) unwrap(await db().from('game_question_keys').insert({ question_id: id, correct_option_id: correct.id }))
  } else {
    unwrap(await db().from('game_question_options').delete().eq('question_id', id))
    unwrap(await db().from('game_question_keys').delete().eq('question_id', id))
  }
  return id
}
export const adminDeleteQuestion = async (id) => unwrap(await db().from('game_questions').delete().eq('id', id))
export const adminToggleQuestion = async (id, is_active) => unwrap(await db().from('game_questions').update({ is_active }).eq('id', id))

// ---- challenges & daily questions ----------------------------------------
export async function adminListChallenges() {
  return unwrap(await db().from('challenges').select('id, title, description, kind, points, is_active').is('couple_id', null).order('kind').order('created_at'))
}
export async function adminSaveChallenge(c) {
  const payload = { title: c.title, description: c.description || '', kind: c.kind, points: Number(c.points) || 0, is_active: c.is_active ?? true }
  if (c.id) return unwrap(await db().from('challenges').update(payload).eq('id', c.id).select().single())
  return unwrap(await db().from('challenges').insert(payload).select().single())
}
export const adminDeleteChallenge = async (id) => unwrap(await db().from('challenges').delete().eq('id', id))

export async function adminListDaily() {
  return unwrap(await db().from('daily_questions').select('id, question, category, scheduled_for, is_active').order('created_at', { ascending: false }))
}
export async function adminSaveDaily(d) {
  const payload = { question: d.question, category: d.category || null, scheduled_for: d.scheduled_for || null, is_active: d.is_active ?? true }
  if (d.id) return unwrap(await db().from('daily_questions').update(payload).eq('id', d.id).select().single())
  return unwrap(await db().from('daily_questions').insert(payload).select().single())
}
export const adminDeleteDaily = async (id) => unwrap(await db().from('daily_questions').delete().eq('id', id))

// ---- reports ---------------------------------------------------------------
export async function adminListReports() {
  return unwrap(await db().from('reports').select('id, target_type, target_id, reason, details, status, created_at').order('created_at', { ascending: false }).limit(100))
}
export const adminSetReportStatus = async (id, status) => unwrap(await db().from('reports').update({ status }).eq('id', id))
