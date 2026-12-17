// Turns Supabase / Postgres / network errors into calm, human sentences.
const MESSAGES = {
  not_authenticated: 'Please sign in again to continue.',
  not_authorized: "You don't have access to that.",
  not_in_couple: 'Connect with your partner first to use this.',
  partner_required: 'This unlocks once your partner accepts your invitation.',
  not_in_season: 'Special monthsary and anniversary challenges open 3 days before and stay open 3 days after the date.',
  already_in_couple: 'This account already belongs to a couple space.',
  couple_required: 'Long-distance games need a connected partner. Try Together mode, or pair up first.',
  couple_already_complete: 'Your couple space is already connected.',
  rate_limited: "You're going a little fast. Please wait a moment and try again.",
  invalid_code: "That code isn't valid. Double-check it or ask for a new one.",
  expired: 'That invitation or room has expired. Ask for a fresh one.',
  own_invitation: "That's your own invitation. Share it with your partner instead!",
  closed: 'That game has already ended.',
  in_progress: 'That game has already started.',
  room_full: 'That room is already full.',
  invalid_state: "That isn't possible right now.",
  waiting_for_partner: 'Waiting for your partner to join the room.',
  players_not_ready: 'Your partner needs to tap "Ready" first.',
  no_questions: 'There are no questions available for those settings. Try different options.',
  round_closed: 'That round has already finished.',
  time_up: "Time's up for this round.",
  wait_for_subject: 'Wait for your partner to answer first.',
  not_your_turn: "It's not your turn.",
  judgement_required: 'Decide whether the guess was right to continue.',
  round_not_finished: 'This round is not finished yet.',
  room_not_active: 'This game is no longer active.',
  invalid_answer: 'Please write an answer (up to 500 characters).',
  invalid_option: "That option isn't part of this question.",
  invalid_note: 'Notes need 1–5,000 characters.',
  not_featured: "That challenge isn't on today's list. Open the Today tab to see what is on.",
  not_revealed: 'Reactions open once you have both answered.',
  invalid_reaction: "That reaction isn't available.",
  answer_first: "Answer today's question first.",
  already_answered: 'They just answered! Refresh to see it.',
  already_nudged: 'You already sent a reminder. Give them a little time. 💜',
  invalid_image: "That photo couldn't be attached. Please try again.",
  invalid_title: 'Write something short (1–120 characters).',
  bucket_full: 'Your bucket list is full (100 dreams!). Tick a few off or remove some first.',
  already_listed: 'That one is already on your list.',
  not_found: 'That item no longer exists.',
  invalid_message: 'Messages need 1–500 characters.',
  chat_unavailable: "There's no chat in Together mode, since you share one phone.",
  room_closed: 'This room is closed, so messages can no longer be sent.',
  mode_not_supported: "This game doesn't support that mode.",
  already_revealed: "Answers are already revealed, so they can't be changed.",
  no_daily_question: "There's no daily question yet.",
  challenge_not_found: "That challenge isn't available.",
}

export function errorCode(err) {
  const msg = typeof err === 'string' ? err : err?.message || ''
  return msg.replace(/^error:\s*/i, '').trim()
}

export function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback
  const raw = errorCode(err)
  if (MESSAGES[raw]) return MESSAGES[raw]
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) return "Can't reach the server. Check your connection and try again."
  if (/invalid login credentials/i.test(raw)) return 'Email or password is incorrect.'
  if (/email not confirmed/i.test(raw)) return 'Please verify your email first. Check your inbox for the link.'
  if (/user already registered|already been registered/i.test(raw)) return 'An account with this email already exists. Try signing in.'
  if (/password should be at least|weak password/i.test(raw)) return 'Choose a stronger password (8+ characters).'
  if (/rate limit|too many requests|over_email_send_rate_limit/i.test(raw)) return 'Too many attempts. Please wait a minute and try again.'
  if (/jwt expired|invalid jwt/i.test(raw)) return 'Your session expired. Please sign in again.'
  if (/row-level security|permission denied/i.test(raw)) return "You don't have permission to do that."
  if (/duplicate key|already exists/i.test(raw)) return 'That already exists.'
  if (/payload too large|exceeded the maximum allowed size/i.test(raw)) return 'That file is too large.'
  if (/mime type .* is not supported|invalid mime/i.test(raw)) return 'That file type is not supported.'
  return fallback
}

/** Soft failures returned as { ok:false, error:'code' } from RPCs */
export const softError = (code) => MESSAGES[code] || 'Something went wrong. Please try again.'
