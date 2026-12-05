import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Send } from 'lucide-react'
import Button from '@/components/common/Button'
import { Textarea } from '@/components/common/Input'
import StickyAction from '@/components/multiplayer/StickyAction'
import { playSound } from '@/utils/sound'
import { cn } from '@/utils/cn'

/** A single answer option card (also used, read-only, in the reveal). */
export function OptionCard({ option, selected, state, onClick, disabled, big = false, badge }) {
  const interactive = Boolean(onClick)
  const Tag = interactive ? 'button' : 'div'
  return (
    <Tag
      type={interactive ? 'button' : undefined}
      role={interactive ? 'radio' : undefined}
      aria-checked={interactive ? Boolean(selected) : undefined}
      disabled={interactive ? disabled : undefined}
      onClick={onClick}
      className={cn(
        'relative flex w-full items-center gap-3 rounded-3xl border-2 p-4 text-left font-bold transition-all',
        big ? 'min-h-32 flex-col justify-center gap-2 text-center sm:min-h-40' : 'min-h-16',
        interactive && 'active:scale-[0.98] disabled:cursor-not-allowed',
        selected ? 'border-primary-600 bg-primary-50 shadow-glow' : 'border-primary-100 bg-white',
        interactive && !selected && 'hover:border-primary-300 hover:bg-primary-50/40',
        state === 'correct' && 'border-success bg-success-soft',
        state === 'wrong' && 'border-danger/50 bg-danger-soft',
        state === 'match' && 'border-success bg-success-soft',
      )}
    >
      {option.emoji && (
        <span className={cn(big ? 'text-5xl sm:text-6xl' : 'text-3xl')} aria-hidden>
          {option.emoji}
        </span>
      )}
      <span className={cn(big ? 'text-lg sm:text-xl' : 'text-base')}>{option.label}</span>
      {selected && interactive && (
        <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-primary-600 text-white">
          <Check className="h-4 w-4" aria-hidden />
        </span>
      )}
      {badge}
    </Tag>
  )
}

/** Pick one option, then lock it in (prevents accidental taps). */
export function ChoiceAnswer({ options, onSubmit, busy, lockLabel = 'Lock in my answer' }) {
  const [selected, setSelected] = useState(null)
  // Clear the pick only when the question's options change. The room re-sends them on every refresh (for example the
  // moment your partner locks in), and resetting on the new array reference silently threw away your selection.
  const optionKey = options.map((o) => o.id).join('|')
  useEffect(() => {
    setSelected(null)
  }, [optionKey])
  const big = options.length === 2 && options.every((o) => o.emoji)
  // No wrapper element: a sticky button can only travel up to the top of its parent, so it must be a direct child
  // of the tall answer area. Wrapped with just the options, it ended up half hidden behind the reaction bar.
  return (
    <>
      <div role="radiogroup" aria-label="Answer options" className={cn('grid gap-3', big ? 'grid-cols-2' : options.length > 3 ? 'sm:grid-cols-2' : '')}>
        {options.map((o) => (
          <OptionCard
            key={o.id}
            option={o}
            big={big}
            selected={selected === o.id}
            disabled={busy}
            onClick={() => {
              playSound('tap')
              setSelected(o.id)
            }}
          />
        ))}
      </div>
      <StickyAction active={Boolean(selected)} className="space-y-1.5">
        <p className="text-center text-xs font-bold text-ink-soft" aria-live="polite">
          {selected ? 'You can still change your pick until you lock it in.' : 'Tap one option to select it.'}
        </p>
        <Button size="lg" full variant="love" icon={Send} disabled={!selected} loading={busy} onClick={() => selected && onSubmit({ optionId: selected })}>
          {lockLabel}
        </Button>
      </StickyAction>
    </>
  )
}

export function TextAnswer({ onSubmit, busy, placeholder = 'Type your answer…', label = 'Your answer', lockLabel = 'Lock in my answer' }) {
  const [text, setText] = useState('')
  const ready = text.trim().length > 0
  // A new question puts the cursor in the answer box, but never pulls it away from something you are already
  // typing (for example a chat message when your partner moves on to the next question).
  const box = useRef(null)
  useEffect(() => {
    const active = document.activeElement
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return
    box.current?.focus()
  }, [])
  return (
    <form
      className="contents"                                   // see ChoiceAnswer: the sticky button needs the tall parent
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) onSubmit({ text: text.trim() })
      }}
    >
      <Textarea
        ref={box}
        label={label}
        wrapperClassName="mt-4 [&>label]:sr-only"
        rows={4}
        maxLength={500}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && ready) onSubmit({ text: text.trim() })
        }}
        className="text-lg"
      />
      <StickyAction active={ready} className="space-y-1.5">
        <p className="text-center text-xs font-bold text-ink-soft">
          {ready ? 'Once locked in, it cannot be changed.' : 'A few words is plenty (up to 500 characters).'}
        </p>
        <Button type="submit" size="lg" full variant="love" icon={Send} disabled={!ready} loading={busy}>
          {lockLabel}
        </Button>
      </StickyAction>
    </form>
  )
}

/** Hidden-answer placeholder card used while waiting for the reveal. */
export function SealedAnswer({ name, done }) {
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={cn('flex items-center gap-3 rounded-3xl border-2 border-dashed p-4', done ? 'border-success bg-success-soft/60' : 'border-primary-200 bg-white')}
    >
      <span className="text-3xl" aria-hidden>
        {done ? '🔒' : '💭'}
      </span>
      <div>
        <p className="font-extrabold">{name}</p>
        <p className="text-sm text-ink-soft">{done ? 'Answer locked in' : 'Still thinking…'}</p>
      </div>
    </motion.div>
  )
}
