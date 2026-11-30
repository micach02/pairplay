import { useState } from 'react'
import { Check, Plus, Shuffle } from 'lucide-react'
import Button from '@/components/common/Button'
import { Card } from '@/components/common/Display'
import { IDEA_FILTERS, ideaOfTheDay } from '@/data/dateIdeas'
import { isoDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

/** A date idea of the day (the same for both partners), with filters, a shuffle and a one-tap "add to our bucket list". */
export default function DateIdeaCard({ onAdd, listed }) {
  const [filter, setFilter] = useState('all')
  const [shift, setShift] = useState(0)
  const [busy, setBusy] = useState(false)
  const idea = ideaOfTheDay(isoDate(), filter, shift)
  const onList = listed.has(idea.title.toLowerCase())

  return (
    <Card className="bg-gradient-to-br from-blush-50 via-white to-primary-50/60" aria-label="Date idea">
      <p className="text-xs font-extrabold uppercase tracking-widest text-blush-600">Date idea{shift === 0 ? ' of the day' : ''}</p>
      <div className="mt-2 flex items-start gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl shadow-soft" aria-hidden>{idea.emoji}</span>
        <div className="min-w-0">
          <h2 className="text-lg leading-tight">{idea.title}</h2>
          <p className="mt-1 text-sm text-ink-soft">{idea.blurb}</p>
          <p className="mt-1.5 flex gap-1.5 text-[0.7rem] font-extrabold">
            <span className="rounded-full bg-primary-100 px-2 py-0.5 text-primary-800">{idea.mode === 'ldr' ? 'Long distance' : 'Together'}</span>
            {idea.free && <span className="rounded-full bg-success-soft px-2 py-0.5 text-success-deep">Free</span>}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {onAdd && (
          <Button
            variant={onList ? 'secondary' : 'love'}
            size="sm"
            icon={onList ? Check : Plus}
            disabled={onList || busy}
            onClick={async () => {
              setBusy(true)
              await onAdd(idea.title)
              setBusy(false)
            }}
          >
            {onList ? 'On our list' : 'Add to our bucket list'}
          </Button>
        )}
        <Button variant="ghost" size="sm" icon={Shuffle} onClick={() => setShift((s) => s + 1)}>Another idea</Button>
      </div>

      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Idea type">
        {IDEA_FILTERS.map((f) => (
          <li key={f.key}>
            <button
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => { setFilter(f.key); setShift(0) }}
              className={cn('rounded-full px-3 py-1 text-xs font-extrabold transition-colors', filter === f.key ? 'bg-primary-600 text-white' : 'bg-white text-ink-soft shadow-soft hover:bg-primary-50')}
            >
              {f.label}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
