import { motion } from 'framer-motion'
import { ArrowRight, Check, Dices, Hourglass, SkipForward } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Badge } from '@/components/common/Display'
import StickyAction from '@/components/multiplayer/StickyAction'
import { usePrefs } from '@/contexts/PrefsContext'
import { isLastRound } from '@/utils/room'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'

const titleCase = (s = '') => s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export default function TruthDareStage({ d, rt }) {
  const { showHints } = usePrefs()
  const { round, room } = d
  const { actions, busy } = rt
  const player = d.playerById[round.subject_player_id]
  const myTurn = d.myIds.has(round.subject_player_id)
  const you = myTurn && !d.together
  const name = you ? 'You' : player?.display_name

  const header = (
    <div className="flex items-center justify-center gap-3">
      <Avatar name={player?.display_name} src={player?.avatar_url} size="md" />
      <p className="text-lg font-extrabold">{you ? "It's your turn" : `${player?.display_name}'s turn`}</p>
    </div>
  )

  // 1) choose Truth / Dare / Random
  if (round.status === 'awaiting_pick') {
    return (
      <div className="space-y-5 text-center">
        {header}
        {myTurn ? (
          <div className="rounded-4xl bg-white p-6 shadow-card">
            <h2 className="text-2xl">Truth or dare?</h2>
            <p className="mt-1 text-sm text-ink-soft">Choose your adventure. You can skip any card, no penalty.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button size="lg" variant="primary" loading={busy} onClick={() => actions.tdPick(round.id, 'truth')}>
                🫣 Truth
              </Button>
              <Button size="lg" variant="love" loading={busy} onClick={() => actions.tdPick(round.id, 'dare')}>
                🔥 Dare
              </Button>
            </div>
            <Button className="mt-3" variant="secondary" full icon={Dices} loading={busy} onClick={() => actions.tdPick(round.id, 'random')}>
              Surprise me
            </Button>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-2 rounded-3xl bg-white p-8 font-semibold text-ink-soft shadow-soft" role="status">
            <Hourglass className="h-5 w-5 animate-pulse" aria-hidden /> Waiting for {name} to choose…
          </p>
        )}
      </div>
    )
  }

  const q = round.question
  const isDare = q?.type === 'dare'

  const card = q && (
    <motion.div
      key={q.id}
      initial={{ opacity: 0, rotateX: -60, y: 20 }}
      animate={{ opacity: 1, rotateX: 0, y: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 18 }}
      style={{ transformPerspective: 900 }}
      className={`relative overflow-hidden rounded-4xl p-7 text-center text-white shadow-glow sm:p-9 ${isDare ? 'bg-gradient-to-br from-blush-500 to-primary-600' : 'bg-gradient-to-br from-primary-600 to-primary-800'}`}
    >
      <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-white/10" aria-hidden />
      <div className="relative">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
          <Badge tone="white">{isDare ? '🔥 DARE' : '🫣 TRUTH'}</Badge>
          {q.category && <Badge tone="white">{titleCase(q.category)}</Badge>}
          {q.is_custom && <Badge tone="white">💜 Yours</Badge>}
        </div>
        <h2 className="text-2xl leading-snug sm:text-3xl">{q.prompt}</h2>
        {q.hint && showHints && <p className="mt-3 text-sm font-semibold italic text-white/85"><span aria-hidden>💬 </span><span className="sr-only">English hint: </span>{q.hint}</p>}
      </div>
    </motion.div>
  )

  // 2) the card is live
  if (round.status === 'active') {
    return (
      <div className="space-y-5">
        {header}
        {card}
        {myTurn ? (
          <StickyAction className="grid gap-3 sm:grid-cols-2">
            <Button
              size="lg"
              variant="primary"
              icon={Check}
              loading={busy}
              onClick={async () => {
                const ok = await actions.tdRespond(round.id, 'completed')
                if (ok) {
                  playSound('match')
                  celebrate({ count: 40, duration: 1400 })
                }
              }}
            >
              {isDare ? 'Done! ✅' : 'Answered ✅'}
            </Button>
            <Button size="lg" variant="secondary" icon={SkipForward} loading={busy} onClick={() => actions.tdRespond(round.id, 'skipped')}>
              Skip, no penalty
            </Button>
          </StickyAction>
        ) : (
          <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-ink-soft" role="status">
            <Hourglass className="h-4 w-4 animate-pulse" aria-hidden /> {name} is on it…
          </p>
        )}
      </div>
    )
  }

  // 3) result
  const done = round.td_result === 'completed'
  const last = isLastRound(d)
  return (
    <div className="space-y-5">
      {card}
      <div className={`rounded-3xl p-5 text-center ${done ? 'bg-success-soft text-success-deep' : 'bg-white shadow-soft'}`} role="status">
        <div className="text-3xl" aria-hidden>
          {done ? '🎉' : '🌿'}
        </div>
        <p className="mt-1 text-lg font-extrabold">{done ? `Nicely done${q ? ` +${q.points}` : ''}!` : 'Skipped, totally fine'}</p>
        <p className="text-sm font-semibold opacity-80">{done ? `${player?.display_name} earned points.` : 'No points lost. On to the next one.'}</p>
      </div>
      <StickyAction>
        <Button size="lg" variant="love" full iconRight={ArrowRight} loading={busy} onClick={() => actions.advance(room.current_round)}>
          {last ? 'See results' : 'Next turn'}
        </Button>
      </StickyAction>
    </div>
  )
}
