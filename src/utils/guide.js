import { ENGINE_GUIDE, GAME_TIPS } from '@/data/gameGuide'
import { isLastRound } from '@/utils/room'

/** The guide for one game: engine rules, adjusted for sequential games, plus game-specific tips and notes. */
export function guideFor(game) {
  const base = ENGINE_GUIDE[game?.engine]
  if (!base) return null
  let steps = base.steps
  if (game.engine === 'guess_subject' && game.config?.sequential) {
    steps = steps.map((s, i) => (i === 1 ? { icon: '✍️', title: 'The star goes first', text: 'The star writes the truth privately. Only then does the partner guess it.' } : s))
  }
  // The game's own written notes that are not numbered steps (safety wording, word meanings…)
  const notes = String(game.instructions ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\d+\.\s/.test(l))
    .filter((l) => !/18\+ ONLY/.test(l))                       // the adults-only warning has its own box
    .filter((l) => !isRulesProse(l) && !/tips under/i.test(l))
  return { ...base, steps, tips: [...(GAME_TIPS[game.slug] ?? [])], notes }
}

// Prose games (Truth or Dare, Love Language Quiz) repeat the rules in their text; the structured steps already cover it.
const isRulesProse = (line) => /take turns|choose truth|answer each question|you may skip|answer the truth|correct guesses|each round is about/i.test(line)

/** "Same pick: +10 each" style label for the points on a question card. null when the game is not scored. */
export function pointsLabel(engine, points) {
  if (!points) return null
  switch (engine) {
    case 'match_choice':
      return `Same pick: +${points} each`
    case 'trivia':
      return `Right pick: +${points}`
    case 'guess_subject':
      return `Good guess: +${points}`
    case 'compare_judge':
      return `Same memory: +${points} each`
    case 'truth_dare':
      return `Finish it: +${points}`
    default:
      return null
  }
}

/** Which of the three round phases is happening now (0, 1 or 2); 3 means all done. */
export function phaseIndex(d) {
  const { game, round } = d
  if (!round) return 0
  if (round.status === 'skipped') return 3
  if (game.engine === 'truth_dare') return round.status === 'awaiting_pick' ? 0 : round.status === 'active' ? 1 : 2
  if (round.status !== 'revealed') return 0
  if (game.engine === 'guess_subject' || game.engine === 'compare_judge') return round.needs_judge && round.matched === null ? 2 : 3
  if (game.engine === 'open_share') return 2
  return 1
}

const nameOf = (p) => p?.display_name ?? 'your partner'

/**
 * The one line that tells the players what to do right now. `current` is the seat this device must answer for
 * (null when it has nothing left to answer). tone: go | star | guess | wait | reveal | judge | calm.
 */
export function instructionFor(d, current = null) {
  const { game, round, room, together, players } = d
  if (!round) return null
  const engine = game.engine
  const partner = d.partner
  const next = isLastRound(d) ? 'See results' : engine === 'truth_dare' ? 'Next turn' : 'Next question'
  const move = together ? `Tap ${next} when you are both ready.` : `Either of you can tap ${next}.`
  const points = round.question?.points ?? 0
  const secret = together ? '' : ' It stays hidden until you both lock in.'

  if (engine === 'truth_dare') {
    const player = d.playerById[round.subject_player_id]
    const mine = d.myIds.has(round.subject_player_id)
    const who = together ? `${nameOf(player)}, your` : 'Your'
    if (round.status === 'awaiting_pick') {
      return mine
        ? { tone: 'go', emoji: '🎲', title: `${who} turn: choose a card`, detail: 'Truth: a question to answer. Dare: a small thing to do.' }
        : { tone: 'wait', emoji: '⏳', title: `Waiting for ${nameOf(player)} to choose…`, detail: 'You are next. Get ready to cheer.' }
    }
    if (round.status === 'active') {
      const dare = round.question?.type === 'dare'
      if (!mine) return { tone: 'wait', emoji: '👀', title: dare ? `${nameOf(player)} is doing the dare` : `${nameOf(player)} is answering`, detail: 'Listen, watch and cheer them on. They tap Done when finished.' }
      return dare
        ? { tone: 'star', emoji: '🔥', title: together ? `${nameOf(player)}, do the dare` : 'Do the dare', detail: `Really do it${together ? '' : ', on a call if you are apart'}, then tap Done.${points ? ` Finishing earns +${points}.` : ''}` }
        : { tone: 'star', emoji: '🫣', title: together ? `${nameOf(player)}, answer the truth` : 'Answer the truth', detail: `Say it out loud${together ? '' : ' (or on a call)'}, then tap Answered.${points ? ` Finishing earns +${points}.` : ''}` }
    }
    if (round.status === 'skipped') return { tone: 'calm', emoji: '🌿', title: 'Card skipped', detail: move }
    return { tone: 'reveal', emoji: '✨', title: round.td_result === 'completed' ? 'Card finished' : 'Card skipped', detail: move }
  }

  if (round.status === 'skipped') return { tone: 'calm', emoji: '🌿', title: 'This question was skipped', detail: `Nothing was revealed. ${move}` }

  if (round.status === 'active') {
    if (!current) {
      if (together) return { tone: 'wait', emoji: '✨', title: 'Revealing…', detail: 'Both turns are in.' }
      return {
        tone: 'wait',
        emoji: '🔒',
        title: `Locked in! Waiting for ${nameOf(partner)}…`,
        detail: engine === 'profile_quiz' ? 'The next question appears once you have both chosen.' : 'You will both see the picks at the same moment.',
      }
    }
    if (d.waitingForSubject && !together && current.id !== round.subject_player_id) {
      return { tone: 'wait', emoji: '⏳', title: `Waiting for ${nameOf(d.subject)} to answer first…`, detail: 'Then it is your turn to guess what they wrote.' }
    }

    const other = players.find((p) => p.id !== current.id)
    const lead = together ? `${current.display_name}, ` : ''
    const cap = (t) => (lead ? lead + t.charAt(0).toLowerCase() + t.slice(1) : t)
    const choice = round.question?.type === 'choice'
    switch (engine) {
      case 'match_choice':
        return { tone: 'go', emoji: '👆', title: cap('Pick one in secret'), detail: `Choose what you prefer. Same pick as ${nameOf(other)}: +${points} each.${together ? '' : ' Hidden until you both lock in.'}` }
      case 'trivia':
        return { tone: 'go', emoji: '🎯', title: cap('Pick the right answer'), detail: `${round.deadline_at ? 'Beat the timer. ' : ''}A right pick scores +${points}.` }
      case 'open_share':
        return { tone: 'go', emoji: '💭', title: cap('Write your honest answer'), detail: `No points, no wrong answers.${secret}` }
      case 'compare_judge':
        return { tone: 'go', emoji: '✍️', title: cap('Write what you remember'), detail: `No discussing yet! If your memories match, you both score +${points}.` }
      case 'profile_quiz':
        return { tone: 'go', emoji: '🫶', title: cap('Choose what is most true for you'), detail: 'Answer for yourself. Results come at the end.' }
      case 'guess_subject': {
        if (current.id === round.subject_player_id) {
          return { tone: 'star', emoji: '⭐', title: cap('This question is about you'), detail: `Tell the truth about yourself. ${nameOf(other)} will try to guess what you say.` }
        }
        return {
          tone: 'guess',
          emoji: '🔎',
          title: cap(`Guess what ${nameOf(d.subject)} says`),
          detail: choice ? `Pick what you think ${nameOf(d.subject)} chose. A right guess scores +${points}, checked automatically.` : `Write what you think ${nameOf(d.subject)} will say. If they accept it, you score +${points}.`,
        }
      }
      default:
        return null
    }
  }

  // revealed
  const judging = round.needs_judge && round.matched === null
  if (judging) {
    if (engine === 'guess_subject') {
      return d.iAmSubject
        ? { tone: 'judge', emoji: '⚖️', title: together ? `${nameOf(d.subject)}, you decide` : 'Your call', detail: 'Compare the two answers. Close enough can count, you are the judge.' }
        : { tone: 'wait', emoji: '⏳', title: `${nameOf(d.subject)} is deciding…`, detail: 'The star judges whether your guess was close enough.' }
    }
    return { tone: 'judge', emoji: '⚖️', title: 'Decide together', detail: 'Read both memories. Either of you can say whether they match.' }
  }
  if (engine === 'profile_quiz') return { tone: 'calm', emoji: '➡️', title: 'Moving to the next question', detail: 'Results come at the end.' }
  const talk = {
    match_choice: 'Say why you picked it.',
    trivia: 'Green marks the right one.',
    open_share: 'Read, then talk as long as you like.',
    guess_subject: 'Laugh and explain.',
    compare_judge: 'Tell the whole story.',
  }[engine]
  const last = room.current_round >= room.total_rounds
  return { tone: 'reveal', emoji: engine === 'open_share' ? '💬' : '👀', title: engine === 'open_share' ? 'Now talk about it' : last ? 'Last reveal!' : 'Revealed!', detail: `${talk} ${move}` }
}
