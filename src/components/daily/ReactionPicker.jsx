import { NOTE_REACTIONS } from '@/data/loveNoteTemplates'
import { cn } from '@/utils/cn'

/** One-tap reactions to your partner's answer. Tapping the one you already chose clears it. */
export default function ReactionPicker({ value, onPick, disabled, label = 'React to their answer' }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {NOTE_REACTIONS.map((e) => {
        const on = value === e
        return (
          <button
            key={e}
            type="button"
            aria-pressed={on}
            aria-label={`${on ? 'Remove' : 'Send'} ${e}`}
            disabled={disabled}
            onClick={() => onPick(on ? null : e)}
            className={cn('flex h-11 w-11 items-center justify-center rounded-full text-xl transition-transform active:scale-90 disabled:opacity-50', on ? 'bg-primary-100 ring-2 ring-primary-400' : 'bg-white shadow-soft hover:scale-110 hover:bg-primary-50')}
          >
            {e}
          </button>
        )
      })}
    </div>
  )
}
