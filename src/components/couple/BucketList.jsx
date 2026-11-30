import { useRef, useState } from 'react'
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import { Card, ProgressBar, Skeleton } from '@/components/common/Display'
import { ConfirmDialog } from '@/components/common/Modal'
import { formatDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

const STARTERS = ['Watch a sunrise together', 'Take a road trip with no plan', 'Learn a dance together', 'Visit a place neither of us has been']

/** Shared dreams to tick off together. Both partners can add, tick and remove. */
export default function BucketList({ bucket, nameOf }) {
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [toRemove, setToRemove] = useState(null)
  const inputRef = useRef(null)
  const open = bucket.items.filter((i) => !i.done)
  const done = bucket.items.filter((i) => i.done)
  const total = bucket.items.length

  const submit = async (value) => {
    const t = value.trim()
    if (!t || busy) return
    setBusy(true)
    const row = await bucket.add(t)
    setBusy(false)
    if (row && value === title) setTitle('')
    inputRef.current?.focus()
  }

  return (
    <Card aria-label="Our bucket list">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl"><ListChecks className="h-5 w-5 text-primary-600" aria-hidden /> Our bucket list</h2>
        {total > 0 && <span className="text-sm font-extrabold text-primary-700">{done.length} of {total} done</span>}
      </div>
      {total > 0 && <ProgressBar value={done.length} max={total} label="Bucket list progress" className="mt-2" />}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(title)
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, 120))}
          maxLength={120}
          enterKeyHint="done"
          autoComplete="off"
          placeholder="Add something you want to do together…"
          aria-label="New bucket list item"
          className="min-h-12 min-w-0 flex-1 rounded-2xl border border-primary-100 bg-white px-4 text-[0.95rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
        />
        <Button type="submit" variant="love" icon={Plus} disabled={!title.trim() || busy} aria-label="Add to bucket list">
          <span className="hidden sm:inline">Add</span>
        </Button>
      </form>

      {bucket.loading ? (
        <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-2xl" />)}</div>
      ) : total === 0 ? (
        <div className="mt-4 rounded-2xl bg-soft-gradient p-4">
          <p className="text-sm font-semibold">Nothing here yet. Start with one of these, or write your own:</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {STARTERS.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => submit(s)} disabled={busy} className="rounded-full border border-primary-200 bg-white px-3 py-1.5 text-xs font-bold hover:bg-primary-50 disabled:opacity-60">
                  + {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          {open.length > 0 && (
            <ul className="mt-4 space-y-2" aria-label="To do together">
              {open.map((i) => <Row key={i.id} item={i} onToggle={bucket.toggle} onRemove={setToRemove} nameOf={nameOf} />)}
            </ul>
          )}
          {open.length === 0 && <p className="mt-4 rounded-2xl bg-success-soft/60 p-3 text-center text-sm font-bold text-success-deep">Everything is ticked off. Time to dream up the next one! ✨</p>}
          {done.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-extrabold uppercase tracking-wider text-ink-soft">Done together ({done.length})</h3>
              <ul className="mt-2 space-y-2" aria-label="Done together">
                {done.map((i) => <Row key={i.id} item={i} onToggle={bucket.toggle} onRemove={setToRemove} nameOf={nameOf} />)}
              </ul>
            </>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(toRemove)}
        onClose={() => setToRemove(null)}
        danger
        title="Remove this from the list?"
        description={toRemove?.title}
        confirmLabel="Remove"
        onConfirm={async () => {
          await bucket.remove(toRemove)
          setToRemove(null)
        }}
      />
    </Card>
  )
}

function Row({ item, onToggle, onRemove, nameOf }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-2xl p-3 transition-colors', item.done ? 'bg-success-soft/40' : 'bg-canvas')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={`${item.done ? 'Mark as not done' : 'Mark as done'}: ${item.title}`}
        onClick={() => onToggle(item)}
        className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors', item.done ? 'border-success bg-success text-white' : 'border-primary-300 bg-white hover:bg-primary-50')}
      >
        {item.done && <Check className="h-4 w-4" aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn('break-words font-bold leading-snug', item.done && 'text-ink-soft line-through decoration-success/50')}>{item.title}</p>
        {item.done ? (
          <p className="text-xs font-semibold text-success-deep">Done{item.done_by ? ` by ${nameOf(item.done_by)}` : ''}{item.done_at ? ` · ${formatDate(item.done_at, 'MMM D')}` : ''}</p>
        ) : (
          item.created_by && <p className="text-xs font-semibold text-ink-soft">Added by {nameOf(item.created_by)}</p>
        )}
      </div>
      <button type="button" onClick={() => onRemove(item)} aria-label={`Remove ${item.title}`} className="shrink-0 rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep">
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </li>
  )
}
