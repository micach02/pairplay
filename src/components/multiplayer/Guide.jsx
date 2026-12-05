import { motion } from 'framer-motion'
import { Check, HelpCircle } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Modal from '@/components/common/Modal'
import { controlsFor } from '@/data/gameGuide'
import { useLocalStorage } from '@/hooks/useMisc'
import { guideFor } from '@/utils/guide'
import { cn } from '@/utils/cn'

const TONES = {
  go: 'border-primary-300 bg-primary-50',
  star: 'border-blush-300 bg-gradient-to-r from-blush-50 to-primary-50',
  guess: 'border-primary-300 bg-gradient-to-r from-primary-50 to-white',
  wait: 'border-primary-100 bg-white',
  reveal: 'border-success/40 bg-success-soft/50',
  judge: 'border-warning/50 bg-warning-soft/70',
  calm: 'border-primary-100 bg-white',
}

/** The one line that tells you what to do right now. Announced to screen readers when it changes. */
export function NowBanner({ instruction, player, compact = false }) {
  if (!instruction) return null
  const { tone, emoji, title, detail } = instruction
  if (compact) {
    // one small line that lives with the main button: "👀 Revealed! … Then tap Next question."
    return (
      <p role="status" aria-live="polite" data-testid="now-banner" className="text-center text-xs font-bold leading-snug text-ink-soft">
        <span aria-hidden>{emoji} </span>
        <span className="text-ink">{title}</span> {detail}
      </p>
    )
  }
  return (
    <motion.div
      key={title}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      aria-live="polite"
      data-testid="now-banner"
      className={cn('flex items-start gap-3 rounded-3xl border-2 p-3 shadow-soft sm:p-4', TONES[tone] ?? TONES.calm)}
    >
      {player ? (
        <span className="relative shrink-0">
          <Avatar name={player.display_name} src={player.avatar_url} size="md" />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm shadow-soft" aria-hidden>{emoji}</span>
        </span>
      ) : (
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-soft', tone === 'wait' && 'animate-pulse')} aria-hidden>{emoji}</span>
      )}
      <div className="min-w-0 text-left">
        <p className="text-base font-extrabold leading-snug sm:text-lg">{title}</p>
        {detail && <p className="mt-0.5 text-[0.8rem] font-semibold leading-snug text-ink-soft sm:text-sm">{detail}</p>}
      </div>
    </motion.div>
  )
}

/** The three phases of a round, with the current one highlighted. `current` 3 = everything done. */
export function RoundSteps({ phases, current }) {
  if (!phases) return null
  return (
    <ol className="flex items-center gap-1.5" aria-label="Round steps">
      {phases.map((label, i) => {
        const done = i < current
        const now = i === current
        return (
          <li key={label} aria-current={now ? 'step' : undefined} className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className={cn('flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1 text-xs font-extrabold transition-colors', now ? 'bg-primary-600 text-white shadow-glow' : done ? 'bg-success-soft text-success-deep' : 'bg-white text-ink-soft shadow-soft')}>
              <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[0.65rem]', now ? 'bg-white text-primary-700' : done ? 'bg-success text-white' : 'bg-primary-100 text-primary-700')} aria-hidden>
                {done ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              <span className="truncate">{label}</span>
              {now && <span className="sr-only"> (now)</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Numbered how-it-works steps. */
export function GuideSteps({ steps, compact = false }) {
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => (
        <li key={s.title} className="flex items-start gap-3">
          <span className={cn('relative flex shrink-0 items-center justify-center rounded-2xl bg-primary-50', compact ? 'h-10 w-10 text-lg' : 'h-12 w-12 text-2xl')} aria-hidden>
            {s.icon}
            <span className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary-600 text-[0.65rem] font-extrabold text-white">{i + 1}</span>
          </span>
          <div className="min-w-0">
            <p className="font-extrabold leading-snug">{s.title}</p>
            <p className="text-sm text-ink-soft">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function Extras({ guide }) {
  const lines = [...guide.notes, ...guide.tips]
  if (!lines.length) return null
  return (
    <div className="rounded-2xl bg-canvas p-3">
      <p className="text-xs font-extrabold uppercase tracking-wider text-ink-soft">Good to know</p>
      <ul className="mt-1.5 space-y-1.5">
        {lines.map((l) => (
          <li key={l} className="flex gap-2 text-sm font-semibold"><span aria-hidden>•</span><span>{l}</span></li>
        ))}
      </ul>
    </div>
  )
}

export function SafetyNote({ game }) {
  const tags = game.tags || []
  if (!tags.includes('naughty')) return null
  return (
    <p role="note" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {tags.includes('explicit')
        ? '🌶️ Adults-only game (18+). It talks openly about sex and desire. Only continue if you both want to; either of you can skip anything or stop, any time.'
        : '🔥 Adults-only game (18+). Flirty and playful. Either of you can skip anything, any time.'}
    </p>
  )
}

/** The goal, the steps, the points and the good-to-knows: used in the waiting room and the in-game sheet. */
export function GuideBody({ game, together, withControls = false, compact = false }) {
  const guide = guideFor(game)
  if (!guide) return null
  return (
    <div className="space-y-4">
      <p className="font-semibold text-ink">{guide.goal}</p>
      <GuideSteps steps={guide.steps} compact={compact} />
      <div className="rounded-2xl bg-warning-soft/70 p-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-warning-deep">🏅 Points</p>
        <p className="mt-1 text-sm font-semibold">{guide.scoring}</p>
      </div>
      <Extras guide={guide} />
      {withControls && (
        <div>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">While you play</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {controlsFor(together).map((c) => (
              <li key={c.title} className="flex items-start gap-2 rounded-2xl border border-primary-100 p-3">
                <span aria-hidden>{c.icon}</span>
                <span><span className="block text-sm font-extrabold">{c.title}</span><span className="block text-xs font-semibold text-ink-soft">{c.text}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** "How to play", available at any moment from the room's top bar. */
export function HowToPlaySheet({ d, open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={`How to play ${d.game.title}`} size="lg">
      <div className="space-y-4">
        <SafetyNote game={d.game} />
        <GuideBody game={d.game} together={d.together} withControls />
        <Button variant="love" full onClick={onClose}>Back to the game</Button>
      </div>
    </Modal>
  )
}

/** The "?" in the room's top bar. A small dot marks it until the guide for this kind of game has been opened once. */
export function HelpButton({ engine, onClick }) {
  const [seen, setSeen] = useLocalStorage(`pp_guide_seen_${engine}`, false)
  return (
    <button
      type="button"
      onClick={() => { setSeen(true); onClick() }}
      aria-label="How to play"
      title="How to play"
      className="relative flex h-9 w-9 items-center justify-center rounded-xl text-primary-700 hover:bg-primary-50"
    >
      <HelpCircle className="h-5 w-5" aria-hidden />
      {!seen && (
        <span data-new className="absolute right-1 top-1 flex h-2.5 w-2.5" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blush-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-white bg-blush-500" />
        </span>
      )}
    </button>
  )
}
