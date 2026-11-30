import { useMemo, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import Button from '@/components/common/Button'
import { Badge, Skeleton } from '@/components/common/Display'
import ReactionPicker from '@/components/daily/ReactionPicker'
import { filterHistory } from '@/utils/daily'
import { formatDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

const FILTERS = [['all', 'All'], ['both', 'Both answered'], ['waiting', 'Only you']]

/** Every question you answered: search it, filter it, read both answers and react to your partner's. */
export default function PastDays({ items, loading, partnerName, onReact, canLoadMore, onLoadMore }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const shown = useMemo(() => filterHistory(items, { query, filter }), [items, query, filter])

  return (
    <section aria-label="Previous questions">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-xl">Previous days</h2>
        {items.length > 0 && <span className="text-xs font-bold text-ink-soft">{items.length} answered</span>}
      </div>

      {items.length > 3 && (
        <div className="mb-3 space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search questions and answers…"
              aria-label="Search previous questions"
              className="min-h-11 w-full rounded-2xl border border-primary-100 bg-white pl-11 pr-10 text-[0.95rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
            />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-soft hover:bg-primary-50"><X className="h-4 w-4" aria-hidden /></button>}
          </div>
          <ul className="flex flex-wrap gap-1.5" aria-label="Filter previous questions">
            {FILTERS.map(([key, label]) => (
              <li key={key}>
                <button type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={cn('rounded-full px-3 py-1 text-xs font-extrabold transition-colors', filter === key ? 'bg-primary-600 text-white' : 'bg-white text-ink-soft shadow-soft hover:bg-primary-50')}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <Skeleton className="h-24 w-full rounded-3xl" />
      ) : items.length === 0 ? (
        <p className="text-sm text-ink-soft">Your answered questions will be kept here.</p>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm font-semibold text-ink-soft shadow-soft" role="status">Nothing matches. Try a different word or filter.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((h) => {
            const date = String(h.date).slice(0, 10)
            return (
              <li key={date}>
                <details className="group rounded-3xl bg-white shadow-soft open:ring-2 open:ring-primary-100">
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                    <span className="mt-0.5 shrink-0 rounded-xl bg-primary-50 px-2.5 py-1 text-center text-xs font-extrabold leading-tight text-primary-800">
                      {formatDate(h.date, 'MMM')}<br /><span className="text-base">{formatDate(h.date, 'D')}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-snug">{h.question}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone="green">You ✓</Badge>
                        {h.partner_answer ? <Badge tone="green">{partnerName || 'Partner'} ✓</Badge> : <Badge tone="gray">No answer</Badge>}
                        {h.category && <Badge tone="purple">{h.category}</Badge>}
                        {h.reaction_received && <span className="text-base" title={`${partnerName || 'They'} reacted`}>{h.reaction_received}</span>}
                      </span>
                    </span>
                    <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-ink-soft transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                    <div className="rounded-2xl border-l-4 border-primary-400 bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">You</p><p className="whitespace-pre-wrap break-words font-semibold">{h.my_answer}</p></div>
                    <div className="rounded-2xl border-l-4 border-blush-400 bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">{partnerName}</p><p className="whitespace-pre-wrap break-words font-semibold">{h.partner_answer ?? 'No answer'}</p></div>
                    {h.partner_answer && (
                      <div className="sm:col-span-2">
                        <p className="mb-1.5 text-xs font-bold text-ink-soft">Your reaction to {partnerName}'s answer</p>
                        <ReactionPicker value={h.reaction_given} onPick={(emoji) => onReact(date, emoji)} label={`React to ${partnerName}'s answer from ${formatDate(h.date, 'MMM D')}`} />
                      </div>
                    )}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}

      {canLoadMore && !query && filter === 'all' && (
        <div className="mt-4 text-center"><Button variant="secondary" size="sm" onClick={onLoadMore}>Show older days</Button></div>
      )}
    </section>
  )
}
