import { motion } from 'framer-motion'
import { ArrowRight, Check, Dices, SkipForward } from 'lucide-react'
import Button from '@/components/common/Button'
import { Badge } from '@/components/common/Display'
import { NowBanner } from '@/components/multiplayer/Guide'
import StickyAction from '@/components/multiplayer/StickyAction'
import { instructionFor, pointsLabel } from '@/utils/guide'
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

  const now = <NowBanner instruction={instructionFor(d)} player={player} />

  // 1) choose Truth / Dare / Random
  if (round.status === 'awaiting_pick') {
    return (
      <div className="space-y-4 text-center">
        {now}
        {myTurn ? (
          <div className="rounded-4xl bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-xl">Truth or dare?</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <PickButton variant="primary" busy={busy} emoji="🫣" title="Truth" text="Answer a question honestly" onClick={() => actions.tdPick(round.id, 'truth')} />
              <PickButton variant="love" busy={busy} emoji="🔥" title="Dare" text="Do a little action" onClick={() => actions.tdPick(round.id, 'dare')} />
            </div>
            <Button className="mt-3" variant="secondary" full icon={Dices} loading={busy} onClick={() => actions.tdPick(round.id, 'random')}>
              Surprise me
            </Button>
          </div>
        ) : (
          <div className="rounded-4xl bg-white p-8 shadow-soft">
            <p className="text-5xl" aria-hidden>🎲</p>
            <p className="mt-2 text-sm font-semibold text-ink-soft">{player?.display_name} is deciding. The card appears on your screen too.</p>
          </div>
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
          {pointsLabel('truth_dare', q.points) && <Badge tone="white">{pointsLabel('truth_dare', q.points)}</Badge>}
        </div>
        <h2 className="text-2xl leading-snug sm:text-3xl">{q.prompt}</h2>
        {q.hint && showHints && <p className="mt-3 text-sm font-semibold italic text-white/85"><span aria-hidden>💡 </span><span className="sr-only">Tip: </span>{q.hint}</p>}
      </div>
    </motion.div>
  )

  // 2) the card is live
  if (round.status === 'active') {
    return (
      <div className="space-y-4">
        {now}
        {card}
        {myTurn && (
          <StickyAction>
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
          </StickyAction>
        )}
      </div>
    )
  }

  // 3) result
  const done = round.td_result === 'completed'
  const last = isLastRound(d)
  return (
    <div className="space-y-4">
      <div className={`rounded-3xl p-5 text-center ${done ? 'bg-success-soft text-success-deep' : 'bg-white shadow-soft'}`} role="status">
        <div className="text-3xl" aria-hidden>
          {done ? '🎉' : '🌿'}
        </div>
        <p className="mt-1 text-lg font-extrabold">{done ? `Nicely done${q ? ` +${q.points}` : ''}!` : 'Skipped, totally fine'}</p>
        <p className="text-sm font-semibold opacity-80">{done ? `${player?.display_name} earned the points.` : 'No points lost. On to the next one.'}</p>
      </div>
      {card}
      <StickyAction className="space-y-2">
        <NowBanner compact instruction={instructionFor(d)} />
        <Button size="lg" variant="love" full iconRight={ArrowRight} loading={busy} onClick={() => actions.advance(room.current_round)}>
          {last ? 'See results' : 'Next turn'}
        </Button>
      </StickyAction>
    </div>
  )
}

/** A big Truth / Dare choice with a short explanation under it. */
function PickButton({ variant, busy, emoji, title, text, onClick }) {
  return (
    <Button size="lg" variant={variant} loading={busy} onClick={onClick} className="!h-auto !min-h-24 !flex-col !gap-0.5 !whitespace-normal !px-3 !py-3 text-center">
      <span className="block text-3xl" aria-hidden>{emoji}</span>
      <span className="block text-lg">{title}</span>
      <span className="block text-xs font-semibold opacity-90">{text}</span>
    </Button>
  )
}
