import { Link } from 'react-router-dom'
import { Award, CalendarHeart, Check, Flame, MessageCircleQuestion, PartyPopper, Play, Target, Trophy, X } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import GameArt from '@/components/games/GameArt'
import { Badge, Card, EmptyState, ProgressBar, Skeleton } from '@/components/common/Display'
import { relativeDay } from '@/utils/milestones'
import { timeAgo } from '@/utils/dates'
import { cn } from '@/utils/cn'

export function SectionTitle({ title, to, linkLabel = 'See all', icon: Icon }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-xl">
        {Icon && <Icon className="h-5 w-5 text-primary-600" aria-hidden />}
        {title}
      </h2>
      {to && (
        <Link to={to} className="text-sm font-bold text-primary-700 hover:underline">
          {linkLabel}
        </Link>
      )}
    </div>
  )
}

export function DailyQuestionCard({ state, loading }) {
  if (loading) return <Skeleton className="h-40 w-full rounded-3xl" />
  const q = state?.question
  return (
    <Card className="relative overflow-hidden bg-soft-gradient">
      <div className="flex items-center gap-2 text-sm font-extrabold text-primary-700">
        <MessageCircleQuestion className="h-4 w-4" aria-hidden /> Today's question
      </div>
      {q ? (
        <>
          <p className="mt-2 text-lg font-extrabold leading-snug">{q.question}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {state.my_answer ? <Badge tone="green">You answered ✓</Badge> : <Badge tone="amber">Waiting for you</Badge>}
            {state.partner_answered ? <Badge tone="green">Partner answered ✓</Badge> : <Badge tone="gray">Partner hasn't yet</Badge>}
          </div>
          <Button as={Link} to="/daily" size="sm" className="mt-4">
            {state.my_answer ? 'See answers' : 'Answer now'}
          </Button>
        </>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">No question today. Check back tomorrow.</p>
      )}
    </Card>
  )
}

export function DailyChallengeCard({ data, loading }) {
  if (loading) return <Skeleton className="h-40 w-full rounded-3xl" />
  const c = data?.challenges?.find((x) => x.id === data.daily_id)
  return (
    <Card>
      <div className="flex items-center gap-2 text-sm font-extrabold text-blush-600">
        <Target className="h-4 w-4" aria-hidden /> Daily challenge
      </div>
      {c ? (
        <>
          <p className="mt-2 text-lg font-extrabold leading-snug">{c.title}</p>
          <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{c.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {c.my_done ? <Badge tone="green">You did it ✓</Badge> : <Badge tone="amber">+{c.points} pts</Badge>}
            {c.partner_done && <Badge tone="green">Partner did it ✓</Badge>}
          </div>
          <Button as={Link} to="/challenges" variant="secondary" size="sm" className="mt-4">
            {c.my_done ? 'More challenges' : 'Take the challenge'}
          </Button>
        </>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">No challenge today.</p>
      )}
    </Card>
  )
}

export function StreakCard({ streak, loading, completed }) {
  if (loading) return <Skeleton className="h-36 w-full rounded-3xl" />
  const s = streak || { current: 0, best: 0, total_days: 0, active_today: false }
  return (
    <Card className="bg-gradient-to-br from-primary-600 to-blush-500 text-white">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-extrabold text-white/90">
            <Flame className="h-4 w-4" aria-hidden /> Connection streak
          </div>
          <p className="mt-1 text-5xl font-extrabold tabular-nums">
            {s.current}
            <span className="ml-1.5 text-lg font-bold text-white/85">day{s.current === 1 ? '' : 's'}</span>
          </p>
        </div>
        <span className="text-4xl" aria-hidden>
          {s.current >= 7 ? '🔥' : s.current > 0 ? '✨' : '🌱'}
        </span>
      </div>
      <p className="mt-2 text-sm font-semibold text-white/90">
        {s.current === 0
          ? s.best > 0
            ? `Fresh start! Your best is ${s.best} days. Any activity today begins a new run.`
            : 'Answer the daily question or play a game to begin.'
          : s.active_today
            ? "You've connected today 💜"
            : 'Do anything together today to keep it going. One missed day is always forgiven.'}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs font-bold">
        <div className="rounded-xl bg-white/15 p-2"><dt className="text-white/80">Best</dt><dd className="text-lg">{s.best}</dd></div>
        <div className="rounded-xl bg-white/15 p-2"><dt className="text-white/80">Active days</dt><dd className="text-lg">{s.total_days}</dd></div>
        <div className="rounded-xl bg-white/15 p-2"><dt className="text-white/80">Challenges</dt><dd className="text-lg">{completed ?? 0}</dd></div>
      </dl>
    </Card>
  )
}

export function UpcomingCard({ items }) {
  return (
    <Card>
      <SectionTitle title="Coming up" to="/calendar" linkLabel="Calendar" icon={CalendarHeart} />
      {items.length ? (
        <ul className="space-y-2">
          {items.map((m) => (
            <li key={m.key} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl shadow-soft" aria-hidden>{m.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold leading-snug">{m.title}</p>
                <p className="text-xs font-semibold text-ink-soft">{m.date.format('ddd, MMM D')}</p>
              </div>
              <Badge tone={m.left <= 3 ? 'pink' : 'gray'} className="shrink-0 whitespace-nowrap">{relativeDay(m.left)}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Add your anniversary or special dates in the calendar to see them here.</p>
      )}
    </Card>
  )
}

export function BadgesCard({ milestones }) {
  return (
    <Card>
      <SectionTitle title="Badges" icon={Award} />
      {milestones?.length ? (
        <ul className="flex flex-wrap gap-2">
          {milestones.slice(0, 8).map((m) => (
            <li key={m.kind} title={m.description} className="flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1.5 text-xs font-extrabold text-warning-deep">
              <span aria-hidden>{m.icon}</span> {m.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Play games and complete challenges to earn badges together.</p>
      )}
    </Card>
  )
}

export function StatsCard({ stats }) {
  if (!stats) return null
  const items = [
    ['Games played', stats.games_played],
    ['Your wins', stats.my_wins],
    ['Partner wins', stats.partner_wins],
    ['Challenges done', stats.challenges_completed],
  ]
  return (
    <Card>
      <SectionTitle title="Couple scoreboard" icon={Trophy} />
      <dl className="grid grid-cols-2 gap-2">
        {items.map(([label, v]) => (
          <div key={label} className="rounded-2xl bg-canvas p-3 text-center">
            <dd className="text-2xl font-extrabold tabular-nums">{v ?? 0}</dd>
            <dt className="text-xs font-bold text-ink-soft">{label}</dt>
          </div>
        ))}
      </dl>
      {stats.favorite_categories?.length > 0 && (
        <p className="mt-3 text-sm text-ink-soft">
          Favorite vibes: {stats.favorite_categories.map((c) => `${c.icon ?? ''} ${c.name}`).join(' · ')}
        </p>
      )}
      {stats.personal_best?.length > 0 && (
        <p className="mt-1 text-xs font-semibold text-ink-soft">Your best: {stats.personal_best.slice(0, 2).map((p) => `${p.game} ${p.points}`).join(' · ')}</p>
      )}
      <p className="mt-2 text-xs text-ink-soft">Friendly and optional. It's all just for fun 💜</p>
    </Card>
  )
}

export function ActiveSessions({ rooms }) {
  if (!rooms?.length) return null
  return (
    <section aria-label="Current game sessions">
      <SectionTitle title="Pick up where you left off" icon={Play} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {rooms.map((r) => (
          <li key={r.id}>
            <Link to={`/room/${r.code}`} className="flex items-center gap-3 rounded-3xl border border-primary-200 bg-white p-3 shadow-soft transition-shadow hover:shadow-card">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl">
                <GameArt game={r.game} emojiClass="text-3xl" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{r.game.title}</p>
                <p className="truncate text-xs font-semibold text-ink-soft">
                  {r.status === 'waiting' ? 'Waiting room' : `Round ${r.current_round}/${r.total_rounds}`} · {r.mode === 'ldr' ? 'Long-distance' : 'Together'}
                </p>
              </div>
              <Badge tone={r.status === 'waiting' ? 'amber' : 'green'}>{r.status === 'waiting' ? 'Waiting' : 'Live'}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RecentGames({ history, loading }) {
  return (
    <section aria-label="Recently played">
      <SectionTitle title="Recently played" icon={Play} />
      {loading ? (
        <Skeleton className="h-28 w-full rounded-3xl" />
      ) : history?.length ? (
        <ul className="space-y-2">
          {history.slice(0, 5).map((h) => {
            const top = [...h.scores].sort((a, b) => b.points - a.points)
            return (
              <li key={h.id}>
                <Link to={`/results/${h.id}`} className="flex items-center gap-3 rounded-2xl border border-primary-100 bg-white p-3 hover:bg-primary-50/40">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                    <GameArt game={h.game} emojiClass="text-2xl" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-extrabold">{h.game.title}</p>
                    <p className="truncate text-xs font-semibold text-ink-soft">
                      {timeAgo(h.completed_at)} · {h.mode === 'ldr' ? 'Long-distance' : 'Together'}
                    </p>
                  </div>
                  <div className="flex -space-x-2">
                    {h.scores.map((s) => (
                      <Avatar key={s.player_id} name={s.display_name} size="xs" ring />
                    ))}
                  </div>
                  {top[0]?.points > 0 && <span className="text-sm font-extrabold tabular-nums text-ink-soft">{top.map((s) => s.points).join(' – ')}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState emoji="🎲" title="No games yet" description="Your finished games will show up here." className="py-8" />
      )}
    </section>
  )
}

export function ActivityFeed({ history, challengeHistory, milestones }) {
  const events = [
    ...(history || []).map((h) => ({ at: h.completed_at, text: `Played ${h.game.title}`, icon: h.game.theme?.emoji ?? '🎮' })),
    ...(challengeHistory || []).map((c) => ({ at: c.completed_on, text: `${c.mine ? 'You' : 'Partner'} completed “${c.title}”`, icon: '🎯' })),
    ...(milestones || []).map((m) => ({ at: m.achieved_at, text: `Earned the ${m.title} badge`, icon: m.icon })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6)
  return (
    <Card>
      <SectionTitle title="Couple activity" />
      {events.length ? (
        <ul className="space-y-2.5">
          {events.map((e, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-canvas text-base" aria-hidden>{e.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{e.text}</span>
                <span className={cn('block text-xs font-semibold text-ink-soft')}>{timeAgo(e.at)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">Your shared activity will appear here.</p>
      )}
    </Card>
  )
}

/** First-run checklist: the shortest path to a first game night. */
export function GettingStarted({ steps, onDismiss }) {
  const done = steps.filter((s) => s.done).length
  const next = steps.find((s) => !s.done)
  return (
    <Card className="border-primary-200 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">Getting started <span aria-hidden>🌱</span></h2>
          <p className="text-sm text-ink-soft">{done} of {steps.length} done. Four small steps to your first game night.</p>
        </div>
        <button onClick={onDismiss} aria-label="Hide getting started" className="rounded-xl p-2 text-ink-soft hover:bg-primary-50"><X className="h-4 w-4" /></button>
      </div>
      <ProgressBar value={done} max={steps.length} label="Getting started progress" className="mt-3" />
      <ol className="mt-4 grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.label} className={`flex items-center gap-3 rounded-2xl p-3 ${s.done ? 'bg-success-soft/60' : s === next ? 'bg-primary-50 ring-2 ring-primary-200' : 'bg-canvas'}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${s.done ? 'bg-success text-white' : 'bg-white text-primary-700 shadow-soft'}`} aria-hidden>
              {s.done ? <Check className="h-4 w-4" /> : steps.indexOf(s) + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-extrabold ${s.done ? 'text-success-deep line-through decoration-success/40' : ''}`}>{s.label}</p>
              {!s.done && <p className="text-xs text-ink-soft">{s.hint}</p>}
            </div>
            {!s.done && <Link to={s.to} className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-primary-700 shadow-soft hover:bg-primary-50">{s.cta}</Link>}
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** A monthsary / anniversary that is happening now (or very soon): the server decides when its challenges open. */
export function OccasionBanner({ occasion }) {
  if (!occasion || Math.abs(occasion.days_away) > 7) return null
  const name = occasion.kind === 'anniversary' ? `${occasion.n}-year anniversary` : `${occasion.n}-month monthsary`
  const active = occasion.active
  const title = occasion.days_away === 0 ? `Happy ${name}! 🎉` : occasion.days_away > 0 ? `Your ${name} is in ${occasion.days_away} day${occasion.days_away === 1 ? '' : 's'}` : `Your ${name} was ${-occasion.days_away} day${occasion.days_away === -1 ? '' : 's'} ago`
  return (
    <section aria-label="Special occasion" className="relative overflow-hidden rounded-3xl border border-blush-200 bg-gradient-to-r from-blush-50 via-white to-primary-50 p-4 shadow-soft sm:p-5" data-testid="occasion-banner">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-soft" aria-hidden>{occasion.kind === 'anniversary' ? '💍' : '💞'}</span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg leading-snug">{title}</h2>
          <p className="text-sm text-ink-soft">{active ? 'Special challenges are open for both of you right now.' : 'Special challenges unlock 3 days before. Plan something sweet.'}</p>
        </div>
        <Link to={active ? '/challenges' : '/calendar'} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-love-gradient px-5 text-sm font-extrabold text-white shadow-glow hover:brightness-105">
          <PartyPopper className="h-4 w-4" aria-hidden /> {active ? 'Open special challenges' : 'See the calendar'}
        </Link>
      </div>
    </section>
  )
}
