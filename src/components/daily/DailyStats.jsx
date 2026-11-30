import { CalendarCheck, Flame, Heart, Trophy } from 'lucide-react'
import { ProgressBar } from '@/components/common/Display'

/** Your streak, your best, how many days you have answered, and how often you answer together. */
export default function DailyStats({ streak, rate, together }) {
  const s = streak ?? {}
  const items = [
    [Flame, s.current ?? 0, 'day streak', 'pink'],
    [Trophy, s.best ?? 0, 'best streak', 'primary'],
    [CalendarCheck, s.total_days ?? 0, 'days answered', 'primary'],
    [Heart, together, 'answered together', 'pink'],
  ]
  return (
    <section aria-label="Your daily question stats">
      <h2 className="mb-3 text-xl">Your streak</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(([Icon, value, label, tone]) => (
          <li key={label} className="rounded-3xl bg-white p-4 text-center shadow-soft">
            <span className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl ${tone === 'pink' ? 'bg-blush-100 text-blush-600' : 'bg-primary-50 text-primary-600'}`}>
              <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
            </span>
            <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
            <p className="text-xs font-bold leading-tight text-ink-soft">{label}</p>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-3xl bg-white p-4 shadow-soft">
        <div className="flex items-center justify-between text-xs font-bold text-ink-soft">
          <span>Answered together in the last 30 days</span>
          <span className="text-primary-700">{Math.round(rate * 100)}%</span>
        </div>
        <ProgressBar value={Math.round(rate * 100)} max={100} label="Answered together in the last 30 days" className="mt-2" />
      </div>
    </section>
  )
}
