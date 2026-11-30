import { Link } from 'react-router-dom'
import { Card } from '@/components/common/Display'
import { journey } from '@/utils/journey'
import { formatDate } from '@/utils/dates'
import { inDays } from '@/utils/profile'
import { cn } from '@/utils/cn'

/** "Our journey": what you have already reached and what is coming, as a vertical timeline. */
export default function JourneyCard({ anniversary }) {
  const { past, upcoming } = journey(anniversary)
  if (!anniversary) {
    return (
      <Card className="bg-soft-gradient" aria-label="Our journey">
        <h2 className="text-xl">Our journey</h2>
        <p className="mt-1 text-sm font-semibold">Add the date you got together and your milestones appear here: every monthsary, 100-day mark and anniversary, with a countdown to the next one.</p>
        <Link to="/pair#edit" className="mt-3 inline-block text-sm font-extrabold text-primary-700 underline">Set our anniversary</Link>
      </Card>
    )
  }
  const rows = [...past.map((i) => ({ ...i, passed: true })), ...upcoming.map((i) => ({ ...i, passed: false }))]
  const nextIdx = rows.findIndex((r) => !r.passed)

  return (
    <Card aria-label="Our journey">
      <h2 className="text-xl">Our journey</h2>
      <ol className="relative mt-4 space-y-4 before:absolute before:bottom-2 before:left-[1.35rem] before:top-2 before:w-0.5 before:bg-primary-100">
        {rows.map((r, i) => (
          <li key={r.key} className="relative flex items-start gap-3" aria-current={i === nextIdx ? 'step' : undefined}>
            <span
              className={cn(
                'z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl',
                r.passed ? 'bg-primary-600 text-white shadow-soft' : i === nextIdx ? 'bg-love-gradient text-white shadow-glow' : 'border-2 border-dashed border-primary-200 bg-white',
              )}
              aria-hidden
            >
              {r.icon}
            </span>
            <div className={cn('min-w-0 pt-1', r.passed && 'opacity-80')}>
              <p className="font-extrabold leading-tight">{r.title}</p>
              <p className="text-xs font-semibold text-ink-soft">
                {formatDate(r.date, 'ddd, MMM D, YYYY')} ·{' '}
                <span className={cn(i === nextIdx && 'font-extrabold text-primary-700')}>
                  {r.passed ? 'reached' : r.left === 0 ? 'today! 🎉' : inDays(r.left)}
                </span>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
