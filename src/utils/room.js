import { answeringOrder, rankPlayers } from '@/utils/scoring'

/** Everything the UI needs, derived from one authoritative server snapshot. */
export function deriveRoom(state) {
  if (!state) return null
  const { room, game, players, scores, rounds, me } = state
  const myPlayers = players.filter((p) => p.controller_id === me)
  const myIds = new Set(myPlayers.map((p) => p.id))
  const round = rounds.find((r) => r.round_no === room.current_round) ?? null
  const together = room.mode === 'together'
  const answered = new Set(round?.answered ?? [])
  const order = answeringOrder(round, players)
  // Players this device still has to answer for, in the right order (subject first)
  const pendingMine = round?.status === 'active' ? order.filter((p) => myIds.has(p.id) && !answered.has(p.id)) : []
  const others = players.filter((p) => !myIds.has(p.id))
  const subject = round?.subject_player_id ? players.find((p) => p.id === round.subject_player_id) : null
  const iAmSubject = Boolean(subject && myIds.has(subject.id))
  const guesser = subject ? players.find((p) => p.id !== subject.id) : null

  return {
    room,
    game,
    players,
    rounds,
    round,
    me,
    myPlayers,
    myIds,
    others,
    partner: others[0] ?? null,
    together,
    isHost: room.host_id === me,
    ranked: rankPlayers(players, scores),
    pendingMine,
    answered,
    subject,
    guesser,
    iAmSubject,
    playerById: Object.fromEntries(players.map((p) => [p.id, p])),
    progress: { current: room.current_round, total: room.total_rounds },
    // For sequential games the guesser has to wait for the subject.
    waitingForSubject:
      Boolean(game?.config?.sequential && subject && round?.status === 'active') && !answered.has(subject.id),
  }
}

export const isLastRound = (d) => d.room.current_round >= d.room.total_rounds

export const engineHasScores = (engine) => ['trivia', 'guess_subject', 'match_choice', 'compare_judge', 'truth_dare'].includes(engine)
