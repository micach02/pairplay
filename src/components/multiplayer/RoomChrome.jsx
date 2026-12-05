import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Flag, Loader2, Wifi, WifiOff } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Modal from '@/components/common/Modal'
import { Select, Textarea } from '@/components/common/Input'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { reportContent } from '@/services/games/gameService'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

export function ConnectionBadge({ status }) {
  const map = {
    live: { icon: Wifi, text: 'Live', cls: 'bg-success-soft text-success-deep' },
    connecting: { icon: Loader2, text: 'Connecting…', cls: 'bg-warning-soft text-warning-deep', spin: true },
    offline: { icon: WifiOff, text: 'Reconnecting…', cls: 'bg-danger-soft text-danger-deep' },
  }
  const m = map[status] || map.connecting
  return (
    <span role="status" className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold', m.cls)}>
      <m.icon className={cn('h-3.5 w-3.5', m.spin && 'animate-spin')} aria-hidden />
      <span className="hidden sm:inline">{m.text}</span>
      <span className="sr-only sm:hidden">{m.text}</span>
    </span>
  )
}

/** Is this player's seat online right now? (guests on this device always are) */
export function isPlayerOnline(player, onlineIds, me) {
  if (player.is_guest) return undefined
  if (player.user_id === me) return true
  return onlineIds.includes(player.user_id)
}

/** Players, live scores, online status and "answered" ticks. */
export function ScoreStrip({ d, onlineIds, showAnswered = false, showScores = true }) {
  const scoring = showScores
  return (
    <ul className="grid grid-cols-2 gap-2 sm:gap-3" aria-label="Players and scores">
      {d.ranked
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const mine = d.myIds.has(p.id)
          const answered = showAnswered && d.answered.has(p.id)
          const isSubject = d.round?.subject_player_id === p.id
          return (
            <li
              key={p.id}
              className={cn(
                'flex items-center gap-2.5 rounded-2xl border bg-white px-3 py-2 shadow-soft transition-colors',
                isSubject ? 'border-primary-400 ring-2 ring-primary-100' : 'border-primary-100',
              )}
            >
              <Avatar name={p.display_name} src={p.avatar_url} size="sm" online={isPlayerOnline(p, onlineIds, d.me)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold leading-tight">
                  {p.display_name}
                </p>
                <p className="text-[0.7rem] font-semibold text-ink-soft">
                  {answered ? (
                    <span className="inline-flex items-center gap-0.5 text-success-deep">
                      <Check className="h-3 w-3" aria-hidden /> Answered
                    </span>
                  ) : isSubject && d.round?.status === 'active' ? (
                    'In the spotlight ✨'
                  ) : p.is_guest ? (
                    'Guest'
                  ) : mine && !d.together ? (
                    'You'                                                          // under the name, so it is never cut off on a phone
                  ) : (
                    ''
                  )}
                </p>
              </div>
              {scoring && (
                <motion.span
                  key={p.points}
                  initial={p.points > 0 ? { scale: 1.5, color: '#22C55E' } : false}
                  animate={{ scale: 1, color: '#25213A' }}
                  className="min-w-8 text-right text-xl font-extrabold tabular-nums"
                  aria-label={`${p.points} points`}
                >
                  {p.points}
                </motion.span>
              )}
            </li>
          )
        })}
    </ul>
  )
}

export function CountdownRing({ seconds, total }) {
  if (seconds === null || seconds === undefined) return null
  const r = 22
  const c = 2 * Math.PI * r
  const frac = total ? Math.max(0, Math.min(1, seconds / total)) : 1
  const urgent = seconds <= 5
  return (
    <div className="relative flex h-14 w-14 items-center justify-center" role="timer" aria-label={`${seconds} seconds left`}>
      <svg viewBox="0 0 52 52" className="-rotate-90">
        <circle cx="26" cy="26" r={r} fill="none" stroke="#EDE9FE" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={urgent ? '#EF4444' : '#8B5CF6'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset .25s linear, stroke .3s' }}
        />
      </svg>
      <span className={cn('absolute text-base font-extrabold tabular-nums', urgent && 'text-danger-deep')}>{seconds}</span>
    </div>
  )
}

const EMOJIS = ['❤️', '😂', '😮', '🔥', '👏', '🥰']

export function ReactionBar({ onReact, disabled, compact = false }) {
  const [cool, setCool] = useState(false)
  return (
    <div className="flex items-center justify-center gap-1.5" role="group" aria-label="Send a reaction">
      {EMOJIS.map((e) => (
        <button
          key={e}
          disabled={disabled || cool}
          onClick={() => {
            onReact(e)
            setCool(true)
            setTimeout(() => setCool(false), 350)
          }}
          aria-label={`Send ${e}`}
          className={cn('flex items-center justify-center rounded-full bg-white shadow-soft transition-transform hover:scale-110 active:scale-90 disabled:opacity-50', compact ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-xl')}
        >
          {e}
        </button>
      ))}
    </div>
  )
}

/** Emoji that drift up the screen. They are ephemeral broadcast messages, never stored. */
export function FloatingReactions({ reactions, me }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center" aria-hidden>
      <AnimatePresence>
        {reactions.map((r, i) => (
          <motion.span
            key={r.id}
            initial={{ opacity: 0, y: 0, scale: 0.6, x: ((i * 37) % 90) - 45 }}
            animate={{ opacity: [0, 1, 1, 0], y: -220, scale: 1.4 }}
            transition={{ duration: 2.4, ease: 'easeOut' }}
            className={cn('absolute text-4xl drop-shadow', r.from === me ? '' : 'ring-0')}
          >
            {r.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}

const REASONS = ['Makes me uncomfortable', 'Inappropriate or offensive', 'Typo or unclear', 'Duplicate', 'Other']

/** Lets players flag a question for admin review. Skipping is separate and always free. */
export function ReportButton({ questionId }) {
  const { user } = useAuth()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(REASONS[0])
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      await reportContent({ userId: user.id, targetType: 'question', targetId: questionId, reason, details })
      toast.success('Thanks, we will review it.')
      setOpen(false)
      setDetails('')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-ink-soft hover:bg-primary-50 hover:text-ink" aria-label="Report this question">
        <Flag className="h-3.5 w-3.5" aria-hidden /> Report
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Report this question"
        description="Tell us what's wrong. You can also simply skip it."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} loading={busy}>Send report</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: r }))} />
          <Textarea label="Details (optional)" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </div>
      </Modal>
    </>
  )
}
