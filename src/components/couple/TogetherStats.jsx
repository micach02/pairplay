import { Flame, Gamepad2, Sparkles, Trophy } from 'lucide-react'
import { Card, ProgressBar } from '@/components/common/Display'
import { nextAnniversary, nextMonthsary } from '@/utils/calendar'
import { progressToNext, togetherBreakdown } from '@/utils/journey'
import { inDays } from '@/utils/profile'

function Countdown({ label, sub, left, progress, barLabel }) {
  return (
    <li className="rounded-3xl bg-white p-4 shadow-soft">
      <p className="text-2xl font-extrabold tabular-nums text-primary-700 sm:text-3xl">{left === 0 ? 'Today' : `${left}d`}</p>
      <p className="mt-0.5 text-xs font-bold leading-tight text-ink-soft">{label}</p>
      <ProgressBar value={Math.round(progress * 100)} max={100} label={barLabel} className="mt-3" />
      <p className="mt-1 text-[0.7rem] font-semibold text-ink-soft">{sub}</p>
    </li>
  )
}

/** Days together, how close the next monthsary and anniversary are, and what you have done together so far. */
export default function TogetherStats({ couple, stats, streak, partnerName }) {
  const b = togetherBreakdown(couple.anniversary)
  const ms = nextMonthsary(couple.anniversary)
  const ann = nextAnniversary(couple.anniversary)
  const s = stats ?? {}

  return (
    <section aria-label="Together in numbers" className="space-y-3">
      <h2 className="text-xl">Together in numbers</h2>
      {couple.anniversary ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <li className="rounded-3xl bg-white p-4 shadow-soft">
            <p className="text-2xl font-extrabold tabular-nums text-primary-700 sm:text-3xl">{b ? b.totalDays.toLocaleString() : '-'}</p>
            <p className="mt-0.5 text-xs font-bold leading-tight text-ink-soft">days together</p>
            {b && <p className="mt-3 text-[0.7rem] font-semibold text-ink-soft">{b.weeks.toLocaleString()} weeks · {b.hours.toLocaleString()} hours</p>}
          </li>
          {ms && <Countdown left={ms.left} label={`to the ${ms.n}-month monthsary`} sub={inDays(ms.left) === 'today' ? 'Happy monthsary! 🎉' : `on ${ms.date.format('MMM D')}`} progress={progressToNext(couple.anniversary, 'monthsary')} barLabel="Progress to the next monthsary" />}
          {ann && <Countdown left={ann.left} label={ann.years >= 1 ? `to your ${ann.years}-year anniversary` : 'to your anniversary'} sub={`on ${ann.date.format('MMM D, YYYY')}`} progress={progressToNext(couple.anniversary, 'anniversary')} barLabel="Progress to the next anniversary" />}
        </ul>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="What you have done together">
        {[
          [Flame, streak?.current ?? 0, streak?.best ? `day streak · best ${streak.best}` : 'day streak', 'pink'],
          [Gamepad2, s.games_played ?? 0, 'games played', 'primary'],
          [Trophy, `${s.my_wins ?? 0} – ${s.partner_wins ?? 0}`, `wins: you vs ${partnerName}`, 'primary'],
          [Sparkles, s.challenges_completed ?? 0, 'challenges done', 'pink'],
        ].map(([Icon, value, label, tone]) => (
          <li key={label} className="rounded-3xl bg-white p-4 text-center shadow-soft">
            <span className={`mx-auto flex h-9 w-9 items-center justify-center rounded-xl ${tone === 'pink' ? 'bg-blush-100 text-blush-600' : 'bg-primary-50 text-primary-600'}`}>
              <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
            </span>
            <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
            <p className="text-xs font-bold leading-tight text-ink-soft">{label}</p>
          </li>
        ))}
      </ul>
      {!couple.anniversary && (
        <Card className="bg-soft-gradient">
          <p className="text-sm font-semibold">Add the date you got together (Edit our space) to see your days together and every monthsary and anniversary on the calendar.</p>
        </Card>
      )}
    </section>
  )
}
