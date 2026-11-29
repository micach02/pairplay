import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, MessageCircleHeart, XCircle } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Badge } from '@/components/common/Display'
import { OptionCard } from '@/components/multiplayer/AnswerInputs'
import StickyAction from '@/components/multiplayer/StickyAction'
import { useT } from '@/contexts/PrefsContext'
import { isLastRound } from '@/utils/room'
import { answeringOrder } from '@/utils/scoring'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'
import { cn } from '@/utils/cn'

function AnswerBubble({ player, answer, question, correctOptionId, delay, label, mine, highlight }) {
  const option = answer?.option_id ? question.options.find((o) => o.id === answer.option_id) : null
  let state
  if (correctOptionId && option) state = option.id === correctOptionId ? 'correct' : 'wrong'
  else if (highlight === 'match' && answer) state = 'match'

  return (
    <motion.div
      initial={{ opacity: 0, rotateY: 90, y: 12 }}
      animate={{ opacity: 1, rotateY: 0, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 220, damping: 20 }}
      style={{ transformPerspective: 800 }}
      className="space-y-2"
    >
      <div className="flex items-center gap-2">
        <Avatar name={player.display_name} src={player.avatar_url} size="xs" />
        <p className="text-sm font-extrabold">
          {player.display_name}
          {mine && <span className="ml-1 text-xs font-bold text-ink-soft">(you)</span>}
        </p>
        {label && <Badge tone="purple">{label}</Badge>}
      </div>
      {!answer ? (
        <div className="rounded-3xl border-2 border-dashed border-primary-200 bg-white/70 p-4 text-sm font-semibold text-ink-soft">No answer in time</div>
      ) : option ? (
        <OptionCard option={option} state={state} big={Boolean(option.emoji) && question.options.length === 2} />
      ) : (
        <div className="whitespace-pre-wrap break-words rounded-3xl border-2 border-primary-100 bg-white p-4 text-lg font-semibold leading-relaxed shadow-soft">“{answer.answer_text}”</div>
      )}
      {answer?.points > 0 && (
        <p className="text-sm font-extrabold text-success-deep" aria-label={`${answer.points} points`}>
          +{answer.points} pts
        </p>
      )}
    </motion.div>
  )
}

export default function RevealPanel({ d, rt }) {
  const t = useT()
  const { round, game, room, players } = d
  const q = round.question
  const engine = game.engine
  const { actions, busy } = rt
  const answers = Object.fromEntries((round.answers || []).map((a) => [a.player_id, a]))
  const order = answeringOrder(round, players)
  const correctId = engine === 'trivia' ? round.key?.correct_option_id : null
  const last = isLastRound(d)
  const judgePending = round.needs_judge && round.matched === null
  const canJudge = engine === 'guess_subject' ? d.iAmSubject : d.myPlayers.length > 0
  const judgerName = engine === 'guess_subject' ? d.subject?.display_name : 'either of you'

  // One-off celebration / sound per revealed round
  const fired = useRef(null)
  useEffect(() => {
    if (fired.current === round.id) return
    if (round.matched === null && !round.needs_judge) {
      playSound('reveal')
      fired.current = round.id
      return
    }
    if (round.matched === true) {
      fired.current = round.id
      playSound('match')
      celebrate({ count: 50, duration: 1500 })
    } else if (round.matched === false) {
      fired.current = round.id
      playSound('miss')
    } else if (round.needs_judge) {
      playSound('reveal')
    }
  }, [round.id, round.matched, round.needs_judge])

  const bannerTone = round.matched === true ? 'success' : round.matched === false ? 'neutral' : 'neutral'

  return (
    <div className="space-y-5">
      <div className={cn('grid gap-3 sm:gap-5', q.type === 'choice' ? 'grid-cols-2' : 'sm:grid-cols-2')}>
        {order.map((p, i) => (
          <AnswerBubble
            key={p.id}
            player={p}
            answer={answers[p.id]}
            question={q}
            correctOptionId={correctId}
            delay={0.15 + i * 0.35}
            mine={d.myIds.has(p.id) && !d.together}
            highlight={engine === 'match_choice' && round.matched ? 'match' : null}
            label={engine === 'guess_subject' ? (p.id === round.subject_player_id ? 'Their answer' : 'The guess') : null}
          />
        ))}
      </div>

      {/* result banner */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 + order.length * 0.35 + 0.1 }}
        className={cn(
          'rounded-3xl p-4 text-center',
          bannerTone === 'success' ? 'bg-success-soft text-success-deep' : 'bg-white text-ink shadow-soft',
        )}
        role="status"
        aria-live="polite"
      >
        {engine === 'match_choice' && (round.matched ? <Banner emoji="💞" title={t('room.match')} sub={`You both get +${q.points}`} /> : <Banner emoji="✨" title={t('room.different')} sub="That's what makes it fun. No points this time." />)}
        {engine === 'trivia' && (
          <Banner
            emoji={round.key?.correct_option_id ? '🎯' : '⏱️'}
            title={`Correct answer: ${q.options.find((o) => o.id === correctId)?.label ?? '—'}`}
            sub={(round.answers || []).some((a) => a.is_correct) ? 'Nice one!' : 'Nobody got it this time.'}
          />
        )}
        {engine === 'guess_subject' && !judgePending && (round.matched ? <Banner emoji="🎯" title="Spot on!" sub={`${d.guesser?.display_name} scores +${q.points}`} /> : <Banner emoji="🤷" title="Not quite" sub="No points, but now you know!" />)}
        {engine === 'compare_judge' && !judgePending && (round.matched ? <Banner emoji="🧠💞" title="Great memory!" sub={`You both get +${q.points}`} /> : <Banner emoji="💭" title="Memories differ" sub="Talk it through. It's more fun that way." />)}
        {engine === 'open_share' && <Banner emoji="💬" title="Talk about it" sub="Take your time. Skip ahead whenever you're ready." />}
        {engine === 'profile_quiz' && <Banner emoji="🔮" title="Locked in" sub="Results come at the end." />}

        {judgePending && (
          <div>
            {round.key?.correct_text && (
              <p className="mb-3 rounded-2xl bg-primary-50 p-3 text-sm font-semibold text-primary-800">
                <MessageCircleHeart className="mr-1 inline h-4 w-4" aria-hidden /> Saved answer: {round.key.correct_text}
              </p>
            )}
            <p className="text-lg font-extrabold">
              {engine === 'guess_subject' ? `Was ${d.guesser?.display_name}'s guess right?` : 'Do your memories match?'}
            </p>
            {canJudge ? (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button variant="primary" icon={CheckCircle2} loading={busy} onClick={() => actions.judge(round.id, true)}>
                  {engine === 'guess_subject' ? 'Spot on!' : 'Yes, a match'}
                </Button>
                <Button variant="secondary" icon={XCircle} loading={busy} onClick={() => actions.judge(round.id, false)}>
                  Not quite
                </Button>
              </div>
            ) : (
              <p className="mt-2 text-sm font-semibold text-ink-soft">Waiting for {judgerName} to decide…</p>
            )}
          </div>
        )}
      </motion.div>

      {engine !== 'profile_quiz' && (
        <StickyAction>
          <Button size="lg" variant="love" full iconRight={ArrowRight} loading={busy} disabled={judgePending} onClick={() => actions.advance(room.current_round)}>
            {last ? t('room.results') : t('room.next')}
          </Button>
        </StickyAction>
      )}
    </div>
  )
}

function Banner({ emoji, title, sub }) {
  return (
    <div>
      <div className="text-3xl" aria-hidden>
        {emoji}
      </div>
      <p className="mt-1 text-lg font-extrabold">{title}</p>
      {sub && <p className="text-sm font-semibold opacity-80">{sub}</p>}
    </div>
  )
}

export function SkippedPanel({ d, rt }) {
  const t = useT()
  const last = isLastRound(d)
  return (
    <div className="space-y-5 text-center">
      <div className="rounded-3xl bg-white p-8 shadow-soft">
        <div className="text-4xl" aria-hidden>
          🌿
        </div>
        <p className="mt-2 text-xl font-extrabold">Skipped, no problem</p>
        <p className="mt-1 text-sm text-ink-soft">Nothing was revealed and no points changed.</p>
      </div>
      <StickyAction>
        <Button size="lg" variant="love" full iconRight={ArrowRight} loading={rt.busy} onClick={() => rt.actions.advance(d.room.current_round)}>
          {last ? t('room.results') : t('room.next')}
        </Button>
      </StickyAction>
    </div>
  )
}

