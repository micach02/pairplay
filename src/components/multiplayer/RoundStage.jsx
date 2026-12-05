import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SkipForward } from 'lucide-react'
import Button from '@/components/common/Button'
import { Badge, ProgressBar } from '@/components/common/Display'
import { ChoiceAnswer, SealedAnswer, TextAnswer } from '@/components/multiplayer/AnswerInputs'
import { NowBanner, RoundSteps } from '@/components/multiplayer/Guide'
import PassPhone from '@/components/multiplayer/PassPhone'
import RevealPanel, { SkippedPanel } from '@/components/multiplayer/RevealPanel'
import TruthDareStage from '@/components/multiplayer/TruthDareStage'
import { CountdownRing, ReportButton, ScoreStrip } from '@/components/multiplayer/RoomChrome'
import { useCountdown } from '@/hooks/useMisc'
import { usePrefs } from '@/contexts/PrefsContext'
import { playSound } from '@/utils/sound'
import { engineHasScores } from '@/utils/room'
import { guideFor, instructionFor, phaseIndex, pointsLabel } from '@/utils/guide'

const titleCase = (s = '') => s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

function QuestionCard({ d, forPlayer }) {
  const { showHints } = usePrefs()
  const { round, game } = d
  const q = round.question
  const guessing = game.engine === 'guess_subject' && forPlayer && forPlayer.id !== round.subject_player_id
  const starring = game.engine === 'guess_subject' && forPlayer && forPlayer.id === round.subject_player_id
  const points = engineHasScores(game.engine) ? pointsLabel(game.engine, q.points) : null
  return (
    <motion.div
      key={round.id}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-4xl bg-white p-5 text-center shadow-card sm:p-7"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary-100/60" aria-hidden />
      <div className="relative">
        <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
          {q.category && game.engine !== 'profile_quiz' && <Badge tone="purple">{titleCase(q.category)}</Badge>}
          {q.is_custom && <Badge tone="pink">💜 Yours</Badge>}
          {starring && <Badge tone="pink">⭐ About you</Badge>}
          {guessing && <Badge tone="purple">🔎 Your guess</Badge>}
          {points && <Badge tone="amber">{points}</Badge>}
        </div>
        {game.engine === 'guess_subject' && (
          <p className="text-xs font-extrabold uppercase tracking-widest text-primary-600">
            {guessing ? `Guess ${d.subject?.display_name}'s answer` : `Question for ${d.subject?.display_name}`}
          </p>
        )}
        <h2 className="mt-2 text-xl leading-snug sm:text-3xl">{q.prompt}</h2>
        {q.hint && showHints && <p className="mt-2 text-sm font-semibold italic text-ink-soft"><span aria-hidden>💡 </span><span className="sr-only">Tip: </span>{q.hint}</p>}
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
      <div className="space-y-3">
        <NowBanner instruction={instructionFor(d, null)} />
        <QuestionCard d={d} />
        <div className="grid gap-3 sm:grid-cols-2">
          {d.players.map((p) => (
            <SealedAnswer key={p.id} name={d.myIds.has(p.id) && !d.together ? 'You' : p.display_name} done={d.answered.has(p.id)} />
          ))}
        </div>
        {!d.together && <p className="text-center text-xs font-bold text-ink-soft">Tip: send a chat message or a reaction while you wait.</p>}
      </div>
    )
  }

  // Sequential game (Guess My Answer): the guesser waits for the star of the round
  if (d.waitingForSubject && !d.together && current.id !== round.subject_player_id) {
    return (
      <div className="space-y-4">
        <NowBanner instruction={instructionFor(d, current)} player={d.subject} />
        <QuestionCard d={d} forPlayer={current} />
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
        hint={game.engine === 'guess_subject' ? (isSubject ? 'This question is about you. Tell the truth.' : `Next you guess what ${d.subject?.display_name} said.`) : 'Your turn is secret until the reveal.'}
      />
    )
  }

  const isChoice = round.question.type === 'choice'
  return (
    <div className="space-y-4">
      <NowBanner instruction={instructionFor(d, current)} player={d.together ? current : null} />
      <QuestionCard d={d} forPlayer={current} />
      {isChoice ? (
        <ChoiceAnswer options={round.question.options} busy={busy} onSubmit={submit} />
      ) : (
        <TextAnswer
          busy={busy}
          onSubmit={submit}
          label="Your answer"
          placeholder={game.engine === 'guess_subject' && current.id !== round.subject_player_id ? `What do you think ${d.subject?.display_name} said?` : game.engine === 'compare_judge' ? 'What do you remember?' : 'Write your answer…'}
        />
      )}
    </div>
  )
}

export default function RoundStage({ d, rt }) {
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
            {game.engine === 'truth_dare' ? 'Turn' : 'Question'} {room.current_round} <span className="font-semibold">of {room.total_rounds}</span>
          </p>
          <div className="flex items-center gap-1">
            {round.question && <ReportButton questionId={round.question.id} />}
            {showSkip && (
              <Button variant="ghost" size="sm" icon={SkipForward} loading={busy} onClick={() => actions.skip(round.id)} className="!min-h-8 text-ink-soft" title="Skips this one for both of you. No points change.">
                Skip, no penalty
              </Button>
            )}
          </div>
        </div>
        <ProgressBar value={room.current_round - (round.status === 'active' || round.status === 'awaiting_pick' ? 1 : 0)} max={room.total_rounds} label="Game progress" />
      </div>

      <RoundSteps phases={guideFor(game)?.phases} current={phaseIndex(d)} />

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
