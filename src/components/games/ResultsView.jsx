import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Gamepad2, MessageCircleHeart, RotateCcw, Trophy } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Badge, Card } from '@/components/common/Display'
import { LOVE_LANGUAGES, LOVE_LANGUAGE_KEYS, QUIZ_DISCLAIMER } from '@/data/loveLanguages'
import { createRoom } from '@/services/multiplayer/roomService'
import { useToast } from '@/contexts/ToastContext'
import { compatibility, outcome, tallyTags } from '@/utils/scoring'
import { engineHasScores } from '@/utils/room'
import { guideFor } from '@/utils/guide'
import { friendlyError } from '@/utils/errors'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'
import { cn } from '@/utils/cn'

const MEDALS = ['🥇', '🥈']
// In these games both partners score together: show a team score, never a winner.
const COOP_ENGINES = ['match_choice', 'compare_judge']

function CompatRing({ percent }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <div className="relative mx-auto flex h-36 w-36 items-center justify-center" role="img" aria-label={`${percent} percent compatible`}>
      <svg viewBox="0 0 120 120" className="-rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#FCE7F3" strokeWidth="12" />
        <motion.circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="url(#cg)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - percent / 100) }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
        <defs>
          <linearGradient id="cg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#F472B6" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute text-center">
        <p className="text-4xl font-extrabold">{percent}%</p>
        <p className="text-xs font-bold text-ink-soft">match</p>
      </div>
    </div>
  )
}

function TeamScore({ d }) {
  const total = d.ranked.reduce((sum, p) => Math.max(sum, p.points), 0)
  return (
    <Card className="text-center">
      <Trophy className="mx-auto h-8 w-8 text-warning" aria-hidden />
      <h2 className="mt-1 text-xl">Team score</h2>
      <p className="mt-1 text-5xl font-extrabold tabular-nums text-gradient">{total}</p>
      <p className="mt-1 text-sm text-ink-soft">You earn points together, with no winners or losers. 💞</p>
      <p className="mt-2 rounded-2xl bg-canvas p-3 text-xs font-semibold text-ink-soft">{guideFor(d.game)?.scoring}</p>
    </Card>
  )
}

/** "3 right picks", "1 good guess", "2 cards done"… */
function tally(engine, n) {
  const word = { trivia: 'right pick', guess_subject: 'good guess', truth_dare: 'card done' }[engine] ?? 'point-scoring round'
  const plural = { 'right pick': 'right picks', 'good guess': 'good guesses', 'card done': 'cards done', 'point-scoring round': 'point-scoring rounds' }[word]
  return `${n} ${n === 1 ? word : plural}`
}

function Scoreboard({ d }) {
  const result = outcome(d.ranked)
  return (
    <Card>
      <div className="text-center">
        <Trophy className="mx-auto h-8 w-8 text-warning" aria-hidden />
        <h2 className="mt-1 text-2xl">
          {result === 'none' ? 'Great game!' : result === 'tie' ? "It's a tie! 💞" : `${d.together || !d.myIds.has(result.id) ? result.display_name : 'You'} ${d.together || !d.myIds.has(result.id) ? 'wins' : 'win'}! 🎉`}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">Friendly competition. Everyone's a winner for showing up.</p>
        <p className="mt-2 rounded-2xl bg-canvas p-3 text-xs font-semibold text-ink-soft">{guideFor(d.game)?.scoring}</p>
      </div>
      <ol className="mt-5 space-y-2">
        {d.ranked.map((p, i) => (
          <motion.li
            key={p.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 + i * 0.2 }}
            className={cn('flex items-center gap-3 rounded-2xl p-3', p.isLeader ? 'bg-warning-soft' : 'bg-canvas')}
          >
            <span className="w-8 text-center text-2xl" aria-hidden>
              {p.isLeader ? MEDALS[0] : MEDALS[1]}
            </span>
            <Avatar name={p.display_name} src={p.avatar_url} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-extrabold">
                {p.display_name} {d.myIds.has(p.id) && !d.together && <span className="text-xs font-bold text-ink-soft">(you)</span>}
              </p>
              <p className="text-xs font-semibold text-ink-soft">{tally(d.game.engine, p.correct)}</p>
            </div>
            <p className="text-2xl font-extrabold tabular-nums">{p.points}</p>
          </motion.li>
        ))}
      </ol>
    </Card>
  )
}

function LoveLanguageResults({ d }) {
  const players = [...d.players].sort((a, b) => a.seat - b.seat)
  const tallies = players.map((p) => ({ p, ...tallyTags(d.rounds, p.id) }))
  const starters = new Set()
  tallies.forEach((t) => t.top.forEach((k) => LOVE_LANGUAGES[k]?.starters.forEach((s) => starters.add(s))))
  const sameTop = tallies.length === 2 && tallies[0].top.some((k) => tallies[1].top.includes(k))

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="text-xl">Your results</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {tallies.map(({ p, top }) => (
            <div key={p.id} className="rounded-3xl bg-canvas p-4 text-center">
              <Avatar name={p.display_name} src={p.avatar_url} size="lg" className="mx-auto" />
              <p className="mt-2 font-extrabold">{p.display_name}</p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {top.map((k) => (
                  <Badge key={k} tone="purple">
                    {LOVE_LANGUAGES[k].icon} {LOVE_LANGUAGES[k].name}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
        {sameTop && <p className="mt-4 rounded-2xl bg-success-soft p-3 text-center text-sm font-bold text-success-deep">💞 You share a top love language: that's a lovely common language to build on.</p>}
      </Card>

      <Card>
        <h2 className="text-xl">Side by side</h2>
        <div className="mt-1 flex flex-wrap gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-primary-500" />{players[0]?.display_name}</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-blush-400" />{players[1]?.display_name}</span>
        </div>
        <div className="mt-4 space-y-4" role="list" aria-label="Love language comparison chart">
          {LOVE_LANGUAGE_KEYS.map((k) => (
            <div key={k} role="listitem">
              <p className="mb-1 text-sm font-extrabold">
                <span aria-hidden>{LOVE_LANGUAGES[k].icon}</span> {LOVE_LANGUAGES[k].name}
              </p>
              {tallies.map((t, i) => {
                const pct = t.percentages[k] || 0
                return (
                  <div key={t.p.id} className="mb-1 flex items-center gap-2">
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-primary-50" role="img" aria-label={`${t.p.display_name}: ${pct}%`}>
                      <motion.div className={cn('h-full rounded-full', i === 0 ? 'bg-primary-500' : 'bg-blush-400')} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, delay: 0.1 * i }} />
                    </div>
                    <span className="w-10 text-right text-xs font-bold tabular-nums text-ink-soft">{pct}%</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 text-xl">
          <MessageCircleHeart className="h-5 w-5 text-blush-500" aria-hidden /> Conversation starters
        </h2>
        <ul className="mt-3 space-y-2">
          {[...starters].map((s) => (
            <li key={s} className="rounded-2xl bg-canvas p-3 text-sm font-semibold">
              {s}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ink-soft">{QUIZ_DISCLAIMER}</p>
      </Card>
    </div>
  )
}

function Recap({ d }) {
  const rounds = d.rounds.filter((r) => r.status === 'revealed' && r.question)
  if (!rounds.length) return null
  const label = (r, p) => {
    const a = (r.answers || []).find((x) => x.player_id === p.id)
    if (!a) return '—'
    if (a.option_id) return r.question.options.find((o) => o.id === a.option_id)?.label ?? '—'
    return a.answer_text
  }
  return (
    <Card>
      <h2 className="text-xl">Round recap</h2>
      <ol className="mt-3 space-y-3">
        {rounds.map((r) => (
          <li key={r.id} className="rounded-2xl bg-canvas p-4">
            <p className="text-sm font-extrabold leading-snug">
              {r.round_no}. {r.question.prompt}
              {r.matched === true && <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-xs text-success-deep">✓ {d.game.engine === 'guess_subject' ? 'Guessed' : 'Matched'}</span>}
            </p>
            {d.game.engine !== 'truth_dare' && (
              <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                {d.players.map((p) => {
                  const a = (r.answers || []).find((x) => x.player_id === p.id)
                  const star = d.game.engine === 'guess_subject' && r.subject_player_id === p.id
                  return (
                    <div key={p.id}>
                      <dt className="text-xs font-bold text-ink-soft">
                        {p.display_name}
                        {star && ' · ⭐ star'}
                        {a?.points > 0 && <span className="ml-1 text-success-deep">+{a.points}</span>}
                      </dt>
                      <dd className="break-words font-semibold">{label(r, p)}</dd>
                    </div>
                  )
                })}
              </dl>
            )}
            {d.game.engine === 'truth_dare' && <p className="mt-1 text-xs font-bold text-ink-soft">{d.playerById[r.subject_player_id]?.display_name} · {r.td_result === 'completed' ? 'finished it ✓' : 'skipped'}</p>}
          </li>
        ))}
      </ol>
    </Card>
  )
}

export default function ResultsView({ d, standalone = false }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [again, setAgain] = useState(false)
  const engine = d.game.engine
  const compat = engine === 'match_choice' || engine === 'compare_judge' ? compatibility(d.rounds) : null
  const celebrated = useRef(false)

  useEffect(() => {
    if (celebrated.current || standalone) return
    celebrated.current = true
    playSound('win')
    celebrate({ count: 160, duration: 3000 })
  }, [standalone])

  const playAgain = async () => {
    setAgain(true)
    try {
      const s = d.room.settings || {}
      const settings = { rounds: d.room.total_rounds, timer: s.timer ?? 0 }
      if (s.category) settings.category = s.category
      if (s.difficulty) settings.difficulty = s.difficulty
      const guest = d.players.find((p) => p.is_guest)
      const { code } = await createRoom({ gameId: d.game.id, mode: d.room.mode, settings, guestName: guest?.display_name ?? null })
      navigate(`/room/${code}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setAgain(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="text-center">
        <div className="text-5xl" aria-hidden>
          {d.game.theme?.emoji ?? '🎉'}
        </div>
        <h1 className="mt-2 text-3xl">{standalone ? d.game.title : 'Game complete!'}</h1>
        <p className="text-ink-soft">{standalone ? 'Final results' : d.game.title}</p>
      </div>

      {compat && (
        <Card className="text-center">
          <h2 className="text-xl">Compatibility</h2>
          <div className="mt-3">
            <CompatRing percent={compat.percent} />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-soft">
            You matched on {compat.matches} of {compat.total} question{compat.total === 1 ? '' : 's'}.{' '}
            {compat.percent >= 70 ? 'You two are in sync! 💞' : compat.percent >= 40 ? 'A lovely mix of alike and different.' : 'Opposites attract, and now you have lots to talk about!'}
          </p>
        </Card>
      )}

      {engineHasScores(engine) && (COOP_ENGINES.includes(engine) ? <TeamScore d={d} /> : <Scoreboard d={d} />)}
      {engine === 'profile_quiz' && <LoveLanguageResults d={d} />}
      {engine !== 'profile_quiz' && <Recap d={d} />}

      <div className="grid gap-3 sm:grid-cols-2">
        {!standalone && (
          <Button size="lg" variant="love" icon={RotateCcw} loading={again} onClick={playAgain}>
            Play again
          </Button>
        )}
        <Button as={Link} to="/games" size="lg" variant="secondary" icon={Gamepad2} className={standalone ? 'sm:col-span-2' : ''}>
          More games
        </Button>
        {!standalone && (
          <Button as={Link} to="/dashboard" variant="ghost" className="sm:col-span-2">
            Back to dashboard
          </Button>
        )}
      </div>
    </div>
  )
}
