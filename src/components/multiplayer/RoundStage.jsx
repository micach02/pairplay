import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Hourglass, SkipForward } from 'lucide-react'
import Button from '@/components/common/Button'
import { Badge, ProgressBar } from '@/components/common/Display'
import { ChoiceAnswer, SealedAnswer, TextAnswer } from '@/components/multiplayer/AnswerInputs'
import PassPhone from '@/components/multiplayer/PassPhone'
import RevealPanel, { SkippedPanel } from '@/components/multiplayer/RevealPanel'
import TruthDareStage from '@/components/multiplayer/TruthDareStage'
import { CountdownRing, ReportButton, ScoreStrip } from '@/components/multiplayer/RoomChrome'
import { useCountdown } from '@/hooks/useMisc'
import { usePrefs } from '@/contexts/PrefsContext'
import { playSound } from '@/utils/sound'
import { engineHasScores } from '@/utils/room'

const titleCase = (s = '') => s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

function roleLabel(d) {
  const { game, round } = d
  switch (game.engine) {
    case 'match_choice':
      return 'Choose secretly. You reveal together.'
    case 'trivia':
      return 'Pick the right answer'
    case 'open_share':
      return 'Answer honestly. You reveal together.'
    case 'compare_judge':
      return 'Write what you remember'
    case 'profile_quiz':
      return 'Pick what feels most true for you'
    case 'guess_subject':
      return d.subject ? `Question for ${d.subject.display_name}` : ''
    default:
      return round?.question?.category ? titleCase(round.question.category) : ''
  }
}

function QuestionCard({ d, forPlayer }) {
  const { showHints } = usePrefs()
  const { round, game } = d
  const q = round.question
  const guessing = game.engine === 'guess_subject' && forPlayer && forPlayer.id !== round.subject_player_id
  return (
    <motion.div
      key={round.id}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-4xl bg-white p-6 text-center shadow-card sm:p-8"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary-100/60" aria-hidden />
      <div className="relative">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
          {q.category && game.engine !== 'profile_quiz' && <Badge tone="purple">{titleCase(q.category)}</Badge>}
          {q.is_custom && <Badge tone="pink">💜 Yours</Badge>}
          {engineHasScores(game.engine) && q.points > 0 && <Badge tone="amber">+{q.points} pts</Badge>}
        </div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-primary-600">
          {guessing ? `Guess ${d.subject?.display_name}'s answer` : roleLabel(d)}
        </p>
        <h2 className="mt-3 text-2xl leading-snug sm:text-3xl">{q.prompt}</h2>
        {q.hint && showHints && <p className="mt-2 text-sm font-semibold italic text-ink-soft"><span aria-hidden>💬 </span><span className="sr-only">English hint: </span>{q.hint}</p>}
        {game.engine === 'guess_subject' && (
          <p className="mt-2 text-sm font-semibold text-ink-soft">
            {guessing ? `(asked to ${d.subject?.display_name}, so “you” means them)` : 'Answer honestly about yourself 💜'}
          </p>
        )}
      </div>
    </motion.div>
  )
}

function AnswerPhase({ d, rt }) {
  const { round, game } = d
  const { actions, busy } = rt
  const current = d.pendingMine[0] // the player (seat) this device must answer for next
  const [ack, setAck] = useState(null)
  const key = current ? `${round.id}:${current.id}` : null

  const submit = async (payload) => {
    playSound('submit')
    await actions.submit({ roundId: round.id, playerId: current.id, ...payload })
  }

  // Waiting: this device has nothing left to answer
  if (!current) {
    return (
      <div className="space-y-3" aria-live="polite">
        <QuestionCard d={d} />
        <div className="grid gap-3 sm:grid-cols-2">
          {d.players.map((p) => (
            <SealedAnswer key={p.id} name={d.myIds.has(p.id) && !d.together ? 'You' : p.display_name} done={d.answered.has(p.id)} />
          ))}
        </div>
        <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-ink-soft">
          <Hourglass className="h-4 w-4 animate-pulse" aria-hidden />
          {d.together ? 'Revealing…' : `Waiting for ${d.partner?.display_name ?? 'your partner'}… answers stay hidden until you've both locked in.`}
        </p>
      </div>
    )
  }

  // Sequential game (Guess My Answer): the guesser waits for the star of the round
  if (d.waitingForSubject && !d.together && current.id !== round.subject_player_id) {
    return (
      <div className="space-y-4">
        <QuestionCard d={d} forPlayer={current} />
        <p className="flex items-center justify-center gap-2 rounded-3xl bg-white p-5 text-center font-semibold text-ink-soft shadow-soft" role="status">
          <Hourglass className="h-5 w-5 animate-pulse" aria-hidden />
          Waiting for {d.subject?.display_name} to answer first…
        </p>
      </div>
    )
  }

  // Together mode: hide the screen until the next player says it's them
  if (d.together && ack !== key) {
    const isSubject = current.id === round.subject_player_id
    return (
      <PassPhone
        player={current}
        onContinue={() => setAck(key)}
        hint={game.engine === 'guess_subject' ? (isSubject ? 'This question is about you.' : `Guess what ${d.subject?.display_name} answered.`) : 'Your answer stays secret until the reveal.'}
      />
    )
  }

  const isChoice = round.question.type === 'choice'
  return (
    <div className="space-y-5">
      {d.together && (
        <p className="text-center text-sm font-extrabold text-primary-700">
          {current.display_name}, it's your turn 🤫
        </p>
      )}
      <QuestionCard d={d} forPlayer={current} />
      {isChoice ? (
        <ChoiceAnswer options={round.question.options} busy={busy} onSubmit={submit} />
      ) : (
        <TextAnswer
          busy={busy}
          onSubmit={submit}
          label="Your answer"
          placeholder={game.engine === 'guess_subject' && current.id !== round.subject_player_id ? `What do you think ${d.subject?.display_name} said?` : 'Write your answer…'}
        />
      )}
    </div>
  )
}

export default function RoundStage({ d, rt }) {
  const { t } = usePrefs()
  const { round, room, game } = d
  const { actions, busy, serverOffsetMs, onlineIds } = rt
  const total = Number(room.settings?.timer) || 0
  const left = useCountdown(round.status === 'active' && round.deadline_at ? round.deadline_at : null, serverOffsetMs)

  // Time's up: ask the server to close the round (idempotent; either device may do it)
  useEffect(() => {
    if (round.status !== 'active' || left !== 0) return
    actions.resolveTimeout(round.id)
    const t = setInterval(() => actions.resolveTimeout(round.id), 2500)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.id, round.status, left])

  // Tick sounds for the last 5 seconds
  useEffect(() => {
    if (left !== null && left > 0 && left <= 5) playSound('tick')
  }, [left])

  // Profile quizzes flow straight on to the next question (answers are revealed at the end)
  const advanced = useRef(null)
  useEffect(() => {
    if (game.engine === 'profile_quiz' && round.status === 'revealed' && advanced.current !== round.id) {
      advanced.current = round.id
      actions.advance(room.current_round, { quiet: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.engine, round.id, round.status])

  const phaseKey = `${round.id}:${round.status}`
  const showSkip = round.status === 'active' || round.status === 'awaiting_pick'
  const partnerOffline = !d.together && d.partner && !onlineIds.includes(d.partner.user_id)
  const showScores = engineHasScores(game.engine)

  const body = useMemo(() => {
    if (game.engine === 'truth_dare') return <TruthDareStage d={d} rt={rt} />
    if (round.status === 'active') return <AnswerPhase d={d} rt={rt} />
    if (round.status === 'revealed') {
      return game.engine === 'profile_quiz' ? (
        <p className="rounded-3xl bg-white p-8 text-center font-semibold text-ink-soft shadow-soft" role="status">Next question…</p>
      ) : (
        <RevealPanel d={d} rt={rt} />
      )
    }
    if (round.status === 'skipped') return <SkippedPanel d={d} rt={rt} />
    return null
  }, [d, rt, round.status, game.engine])

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-extrabold text-ink-soft" aria-live="polite">
            {game.engine === 'truth_dare' ? 'Turn' : t('room.question')} {room.current_round} <span className="font-semibold">{t('room.of')} {room.total_rounds}</span>
          </p>
          <div className="flex items-center gap-1">
            {round.question && <ReportButton questionId={round.question.id} />}
            {showSkip && (
              <Button variant="ghost" size="sm" icon={SkipForward} loading={busy} onClick={() => actions.skip(round.id)} className="!min-h-8 text-ink-soft">
                {t('room.skip')}
              </Button>
            )}
          </div>
        </div>
        <ProgressBar value={room.current_round - (round.status === 'active' || round.status === 'awaiting_pick' ? 1 : 0)} max={room.total_rounds} label="Game progress" />
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <ScoreStrip d={d} onlineIds={onlineIds} showAnswered={round.status === 'active' && !d.together} showScores={showScores} />
        </div>
        {left !== null && round.status === 'active' && <CountdownRing seconds={left} total={total} />}
      </div>

      {partnerOffline && round.status !== 'revealed' && (
        <p role="status" className="rounded-2xl bg-warning-soft px-4 py-2.5 text-center text-sm font-semibold text-warning-deep">
          {d.partner.display_name} seems to be offline. The game will wait. They can rejoin with the same link.
        </p>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={phaseKey} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
          {body}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
