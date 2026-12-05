import { describe, it, expect } from 'vitest'
import { ENGINE_GUIDE, controlsFor } from '../../src/data/gameGuide.js'
import { guideFor, instructionFor, phaseIndex, pointsLabel } from '../../src/utils/guide.js'
import { deriveRoom } from '../../src/utils/room.js'

const ana = { id: 'pa', user_id: 'ua', controller_id: 'ua', seat: 1, display_name: 'Ana' }
const ben = { id: 'pb', user_id: 'ub', controller_id: 'ub', seat: 2, display_name: 'Ben' }
const sam = { id: 'ps', user_id: null, controller_id: 'ua', seat: 2, display_name: 'Sam', is_guest: true }

/** A room snapshot like get_room_state returns, from `me`'s point of view. */
function room({ engine, me = 'ua', mode = 'ldr', round = {}, config = {}, total = 3, current = 1 }) {
  const players = mode === 'together' ? [ana, sam] : [ana, ben]
  return deriveRoom({
    me,
    room: { mode, current_round: current, total_rounds: total, settings: {} },
    game: { engine, config, tags: [], instructions: '' },
    players,
    scores: [],
    rounds: [{ id: 'r', round_no: current, status: 'active', answered: [], question: { type: 'choice', points: 10, options: [] }, ...round }],
  })
}
const now = (d) => instructionFor(d, d.pendingMine[0] ?? null)

describe('what to do now: answering', () => {
  it('tells a match player to pick in secret, what scores, and that it stays hidden', () => {
    const i = now(room({ engine: 'match_choice' }))
    expect(i).toMatchObject({ tone: 'go', title: 'Pick one in secret' })
    expect(i.detail).toContain('Same pick as Ben')
    expect(i.detail).toContain('+10')
    expect(i.detail).toContain('Hidden until you both lock in')
  })
  it('on one shared phone names whose turn it is and drops the two-device wording', () => {
    const i = now(room({ engine: 'match_choice', mode: 'together' }))
    expect(i.title).toBe('Ana, pick one in secret')
    expect(i.detail).not.toContain('Hidden until')
  })
  it('mentions the timer only when there is one', () => {
    expect(now(room({ engine: 'trivia', round: { deadline_at: '2030-01-01T00:00:00Z' } })).detail).toContain('Beat the timer')
    expect(now(room({ engine: 'trivia' })).detail).not.toContain('timer')
  })
  it('gives the star and the guesser different instructions', () => {
    const star = now(room({ engine: 'guess_subject', round: { subject_player_id: 'pa', question: { type: 'text', points: 10 } } }))
    expect(star).toMatchObject({ tone: 'star', title: 'This question is about you' })
    expect(star.detail).toContain('Ben will try to guess')
    const guess = now(room({ engine: 'guess_subject', me: 'ub', round: { subject_player_id: 'pa', question: { type: 'text', points: 10 } } }))
    expect(guess).toMatchObject({ tone: 'guess', title: 'Guess what Ana says' })
    expect(guess.detail).toContain('If they accept it, you score +10')
    expect(now(room({ engine: 'guess_subject', me: 'ub', round: { subject_player_id: 'pa' } })).detail).toContain('checked automatically')
  })
  it('makes the guesser wait for the star in a sequential game', () => {
    const d = room({ engine: 'guess_subject', me: 'ub', config: { sequential: true }, round: { subject_player_id: 'pa' } })
    expect(now(d)).toMatchObject({ tone: 'wait', title: 'Waiting for Ana to answer first…' })
  })
  it('after locking in, says who you are waiting for', () => {
    const d = room({ engine: 'open_share', round: { answered: ['pa'] } })
    expect(now(d)).toMatchObject({ tone: 'wait', title: 'Locked in! Waiting for Ben…' })
  })
  it('covers writing games and the quiz', () => {
    expect(now(room({ engine: 'compare_judge' })).detail).toContain('No discussing yet')
    expect(now(room({ engine: 'open_share' })).detail).toContain('No points')
    expect(now(room({ engine: 'profile_quiz' })).detail).toContain('Results come at the end')
  })
})

describe('what to do now: reveal, judging and skipping', () => {
  const revealed = (extra) => ({ status: 'revealed', subject_player_id: 'pa', answered: ['pa', 'pb'], ...extra })
  it('only the star judges a guess; the guesser is told who is deciding', () => {
    const judge = instructionFor(room({ engine: 'guess_subject', round: revealed({ needs_judge: true, matched: null }) }))
    expect(judge).toMatchObject({ tone: 'judge', title: 'Your call' })
    const other = instructionFor(room({ engine: 'guess_subject', me: 'ub', round: revealed({ needs_judge: true, matched: null }) }))
    expect(other).toMatchObject({ tone: 'wait', title: 'Ana is deciding…' })
  })
  it('either of you decides whether memories match', () => {
    expect(instructionFor(room({ engine: 'compare_judge', me: 'ub', round: revealed({ needs_judge: true, matched: null }) })).title).toBe('Decide together')
  })
  it('after the reveal says what to do next and who can move on', () => {
    const i = instructionFor(room({ engine: 'match_choice', round: revealed({ matched: true }) }))
    expect(i.detail).toContain('Next question')
    expect(i.detail).toContain('Either of you can tap Next question')
    expect(instructionFor(room({ engine: 'match_choice', current: 3, round: revealed({ matched: false }) })).detail).toContain('See results')
    expect(instructionFor(room({ engine: 'match_choice', mode: 'together', round: revealed({ matched: false }) })).detail).toContain('both ready')
    expect(instructionFor(room({ engine: 'open_share', round: revealed({}) })).title).toBe('Now talk about it')
  })
  it('explains a skipped question', () => {
    expect(instructionFor(room({ engine: 'trivia', round: { status: 'skipped' } })).detail).toContain('Nothing was revealed')
  })
})

describe('what to do now: truth or dare', () => {
  const turn = (extra) => ({ subject_player_id: 'pa', question: { type: 'dare', points: 15 }, ...extra })
  it('the player whose turn it is chooses; the other waits', () => {
    expect(instructionFor(room({ engine: 'truth_dare', round: turn({ status: 'awaiting_pick', question: null }) })).title).toBe('Your turn: choose a card')
    expect(instructionFor(room({ engine: 'truth_dare', me: 'ub', round: turn({ status: 'awaiting_pick', question: null }) })).title).toBe('Waiting for Ana to choose…')
  })
  it('explains how to finish a dare or a truth, and what it earns', () => {
    const dare = instructionFor(room({ engine: 'truth_dare', round: turn({ status: 'active' }) }))
    expect(dare.title).toBe('Do the dare')
    expect(dare.detail).toContain('then tap Done')
    expect(dare.detail).toContain('+15')
    const truth = instructionFor(room({ engine: 'truth_dare', round: turn({ status: 'active', question: { type: 'truth', points: 10 } }) }))
    expect(truth.detail).toContain('then tap Answered')
    expect(instructionFor(room({ engine: 'truth_dare', me: 'ub', round: turn({ status: 'active' }) })).title).toBe('Ana is doing the dare')
  })
  it('after a card, says to take the next turn', () => {
    expect(instructionFor(room({ engine: 'truth_dare', round: turn({ status: 'revealed', td_result: 'completed' }) })).detail).toBe('Either of you can tap Next turn.')
  })
})

describe('round phases', () => {
  it('walk through the three steps of each engine', () => {
    expect(phaseIndex(room({ engine: 'match_choice' }))).toBe(0)
    expect(phaseIndex(room({ engine: 'match_choice', round: { status: 'revealed', matched: true } }))).toBe(1)
    expect(phaseIndex(room({ engine: 'guess_subject', round: { status: 'revealed', needs_judge: true, matched: null } }))).toBe(2)
    expect(phaseIndex(room({ engine: 'guess_subject', round: { status: 'revealed', needs_judge: false, matched: true } }))).toBe(3)
    expect(phaseIndex(room({ engine: 'open_share', round: { status: 'revealed' } }))).toBe(2)
    expect(phaseIndex(room({ engine: 'truth_dare', round: { status: 'awaiting_pick' } }))).toBe(0)
    expect(phaseIndex(room({ engine: 'truth_dare', round: { status: 'active' } }))).toBe(1)
    expect(phaseIndex(room({ engine: 'trivia', round: { status: 'skipped' } }))).toBe(3)
  })
})

describe('points and guides', () => {
  it('labels points by what you have to do to get them', () => {
    expect(pointsLabel('match_choice', 10)).toBe('Same pick: +10 each')
    expect(pointsLabel('guess_subject', 10)).toBe('Good guess: +10')
    expect(pointsLabel('truth_dare', 15)).toBe('Finish it: +15')
    expect(pointsLabel('open_share', 10)).toBeNull()
    expect(pointsLabel('trivia', 0)).toBeNull()
  })
  it('every engine has a goal, three phases, three steps and a scoring line', () => {
    for (const g of Object.values(ENGINE_GUIDE)) {
      expect(g.goal.length).toBeGreaterThan(10)
      expect(g.phases).toHaveLength(3)
      expect(g.steps).toHaveLength(3)
      expect(g.scoring.length).toBeGreaterThan(20)
    }
  })
  it('adjusts sequential games and keeps only the extra notes from the game text', () => {
    const seq = guideFor({ engine: 'guess_subject', config: { sequential: true }, instructions: '1. a\n2. b' })
    expect(seq.steps[1].title).toBe('The star goes first')
    const g = guideFor({ engine: 'open_share', slug: 'pamilya-pangarap', instructions: '1. x\r\n2. y\r\nPamilya = family. Pangarap = dream.' })
    expect(g.notes).toEqual(['Pamilya = family. Pangarap = dream.'])
    const adult = guideFor({ engine: 'truth_dare', slug: 'init-truth-dare', instructions: '1. a\n🔥 18+ ONLY: Flirty.' })
    expect(adult.notes).toEqual([])                                   // the warning has its own box
    expect(guideFor({ engine: 'challenges' })).toBeNull()
  })
  it('lists the right controls for one phone and for two', () => {
    expect(controlsFor(false).map((c) => c.title)).toContain('Chat and reactions')
    expect(controlsFor(true).map((c) => c.title)).toContain('Secret turns')
  })
})
