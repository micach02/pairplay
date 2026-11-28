// Pure presentation helpers. NOTE: authoritative scoring happens in PostgreSQL
// (see supabase/migrations/..._game_engine.sql). These functions only *summarise*
// server-provided state for display (percentages, ranks, tag tallies).

/** % of fully-resolved rounds in which the partners matched. null if nothing to compare. */
export function compatibility(rounds = []) {
  const resolved = rounds.filter((r) => r.status === 'revealed' && typeof r.matched === 'boolean')
  if (!resolved.length) return null
  const matches = resolved.filter((r) => r.matched).length
  return { percent: Math.round((matches / resolved.length) * 100), matches, total: resolved.length }
}

/** Players with their points, ranked (ties share a rank). */
export function rankPlayers(players = [], scores = []) {
  const byPlayer = Object.fromEntries(scores.map((s) => [s.player_id, s]))
  const rows = players.map((p) => ({
    ...p,
    points: byPlayer[p.id]?.points ?? 0,
    correct: byPlayer[p.id]?.correct_count ?? 0,
  }))
  rows.sort((a, b) => b.points - a.points || a.seat - b.seat)
  let rank = 0
  let prev = null
  rows.forEach((r, i) => {
    if (prev === null || r.points !== prev) rank = i + 1
    r.rank = rank
    prev = r.points
  })
  const top = rows[0]?.points ?? 0
  rows.forEach((r) => {
    r.isLeader = top > 0 && r.points === top
  })
  return rows
}

/** 'tie' | 'none' | the winning row */
export function outcome(ranked = []) {
  if (!ranked.length || ranked.every((r) => r.points === 0)) return 'none'
  const leaders = ranked.filter((r) => r.isLeader)
  return leaders.length > 1 ? 'tie' : leaders[0]
}

/** Count option tags (e.g. love languages) chosen by one player across revealed rounds. */
export function tallyTags(rounds = [], playerId) {
  const counts = {}
  let total = 0
  for (const r of rounds) {
    const ans = (r.answers || []).find((a) => a.player_id === playerId)
    if (!ans?.option_id) continue
    const tag = r.question?.options?.find((o) => o.id === ans.option_id)?.tag
    if (!tag) continue
    counts[tag] = (counts[tag] || 0) + 1
    total += 1
  }
  const percentages = Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Math.round((v / total) * 100)]))
  const ordered = Object.entries(counts).sort((a, b) => b[1] - a[1])
  const topCount = ordered[0]?.[1] ?? 0
  const top = ordered.filter(([, v]) => v === topCount).map(([k]) => k)
  return { counts, percentages, total, top }
}

/** Which round index each player still needs to answer (for pass-the-phone ordering). */
export function answeringOrder(round, players) {
  const seats = [...players].sort((a, b) => a.seat - b.seat)
  if (!round?.subject_player_id) return seats
  const subject = seats.find((p) => p.id === round.subject_player_id)
  return subject ? [subject, ...seats.filter((p) => p.id !== subject.id)] : seats
}
