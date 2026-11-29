import { Link } from 'react-router-dom'
import { Award, Cake, Heart, Mail, Pencil, Quote, Sparkles } from 'lucide-react'
import { Card, Skeleton } from '@/components/common/Display'
import { FACT_FIELDS, loveLanguage } from '@/data/profile'
import { useCouple } from '@/contexts/CoupleContext'
import { useAsync } from '@/hooks/useAsync'
import { refreshMilestones } from '@/services/couples/activityService'
import { formatDate } from '@/utils/dates'
import { birthdayInfo, filledFacts, hasProfileExtras, inDays, zodiac } from '@/utils/profile'
import { cn } from '@/utils/cn'

export function StatTile({ icon: Icon, value, label, tone = 'primary' }) {
  return (
    <li className="rounded-3xl bg-white p-4 text-center shadow-soft">
      <span className={cn('mx-auto flex h-9 w-9 items-center justify-center rounded-xl', tone === 'pink' ? 'bg-blush-100 text-blush-600' : 'bg-primary-50 text-primary-600')}>
        <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
      </span>
      <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-xs font-bold leading-tight text-ink-soft">{label}</p>
    </li>
  )
}

/** The bio, set like a pull-quote. */
export function AboutCard({ person, name, you = false }) {
  const bio = person?.bio?.trim()
  return (
    <Card className="relative overflow-hidden bg-gradient-to-br from-primary-50/70 to-white" aria-label={you ? 'About you' : `About ${name}`}>
      <Quote className="pointer-events-none absolute -right-2 -top-2 h-24 w-24 rotate-12 text-primary-200/60" aria-hidden />
      <h2 className="relative text-lg">{you ? 'About me' : `About ${name}`}</h2>
      {bio ? (
        <p className="relative mt-2 whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed">{bio}</p>
      ) : you ? (
        <p className="relative mt-2 text-sm text-ink-soft">
          Nothing here yet. A line or two about you makes this feel like yours.{' '}
          <Link to="/profile/edit#bio" className="font-bold text-primary-700 underline">Write your bio</Link>
        </p>
      ) : (
        <p className="relative mt-2 text-sm text-ink-soft">
          {name} hasn't written a bio yet. Maybe ask them what they'd put there?{' '}
          <Link to="/notes" className="font-bold text-primary-700 underline">Send a love note</Link>
        </p>
      )}
    </Card>
  )
}

function Fact({ emoji, label, children, sub }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-canvas p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-soft" aria-hidden>{emoji}</span>
      <div className="min-w-0">
        <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-ink-soft">{label}</p>
        <p className="break-words font-extrabold leading-snug">{children}</p>
        {sub && <p className="text-xs font-semibold text-ink-soft">{sub}</p>}
      </div>
    </li>
  )
}

/** Birthday, star sign, love language and favorites: the "get to know me" details. */
export function FactsCard({ person, name, you = false }) {
  if (!hasProfileExtras(person)) return null
  const b = birthdayInfo(person.birthday)
  const sign = zodiac(person.birthday)
  const love = loveLanguage(person.love_language)
  const facts = filledFacts(person.facts, FACT_FIELDS)
  const empty = !b && !love && facts.length === 0

  return (
    <Card aria-label={you ? 'Get to know you' : `Get to know ${name}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg">{you ? 'Get to know me' : `Get to know ${name}`}</h2>
        {you && (
          <Link to="/profile/edit" className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-extrabold text-primary-700 hover:bg-primary-50">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
          </Link>
        )}
      </div>
      {empty ? (
        <p className="mt-2 text-sm text-ink-soft">
          {you ? (
            <>Add your birthday, love language and a few favorites so your partner knows exactly how to make your day. <Link to="/profile/edit" className="font-bold text-primary-700 underline">Fill them in</Link></>
          ) : (
            <>{name} hasn't shared these yet. They're a great thing to ask about on your next date.</>
          )}
        </p>
      ) : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {b && (
            <Fact emoji="🎂" label="Birthday" sub={b.left === 0 ? `Turns ${b.turning} today! 🎉` : `Turns ${b.turning} ${inDays(b.left)}`}>
              {formatDate(b.date, 'MMMM D')}
            </Fact>
          )}
          {sign && <Fact emoji={sign.emoji} label="Star sign">{sign.sign}</Fact>}
          {love && <Fact emoji={love.emoji} label="Love language" sub={love.blurb}>{love.label}</Fact>}
          {facts.map((f) => <Fact key={f.key} emoji={f.emoji} label={f.label}>{f.value}</Fact>)}
        </ul>
      )}
    </Card>
  )
}

/** Partner only: how to make them feel loved, based on their chosen love language. */
export function LoveLanguageCard({ person, name }) {
  const love = loveLanguage(person?.love_language)
  if (!love) return null
  return (
    <Card className="border-blush-200 bg-gradient-to-br from-blush-50 to-white" aria-label={`How ${name} feels loved`}>
      <h2 className="flex items-center gap-2 text-lg"><Heart className="h-5 w-5 text-blush-600" aria-hidden /> How {name} feels loved</h2>
      <p className="mt-1 text-sm font-semibold text-ink-soft"><span aria-hidden>{love.emoji}</span> {love.label}. {love.blurb}</p>
      <ul className="mt-3 space-y-2">
        {love.tips.map((t) => (
          <li key={t} className="flex items-start gap-2 rounded-2xl bg-white p-3 text-sm font-semibold shadow-soft">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blush-500" aria-hidden /> {t}
          </li>
        ))}
      </ul>
      <Link to="/notes" className="mt-3 inline-flex items-center gap-1.5 text-sm font-extrabold text-blush-700 underline">
        <Mail className="h-4 w-4" aria-hidden /> Write {name} a note
      </Link>
    </Card>
  )
}

/** Birthday banner shown when a birthday is close. */
export function BirthdayNudge({ person, name, you = false }) {
  const b = birthdayInfo(person?.birthday)
  if (!b || b.left > 30) return null
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm font-extrabold text-warning-deep" role="status">
      <Cake className="h-4 w-4 shrink-0" aria-hidden />
      {b.left === 0
        ? you ? 'Happy birthday! 🎉' : `It's ${name}'s birthday today! 🎉`
        : you ? `Your birthday is ${inDays(b.left)}.` : `${name}'s birthday is ${inDays(b.left)}. Time to plan something sweet.`}
      {!you && <Link to="/calendar" className="ml-auto shrink-0 underline">Calendar</Link>}
    </p>
  )
}

/** Badges the couple has earned together (milestones), newest first. */
export function BadgesEarned() {
  const { couple } = useCouple()
  const milestones = useAsync(refreshMilestones, [couple?.id])
  const list = milestones.data ?? []
  return (
    <section aria-label="Badges earned together">
      <h2 className="mb-3 flex items-center gap-2 text-xl"><Award className="h-5 w-5 text-warning" aria-hidden /> Badges you've earned</h2>
      {milestones.loading && !milestones.data ? (
        <Skeleton className="h-24 rounded-3xl" />
      ) : list.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((m) => (
            <li key={m.kind} className="flex items-center gap-3 rounded-3xl bg-white p-3 shadow-soft">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-warning-soft text-2xl" aria-hidden>{m.icon}</span>
              <div className="min-w-0">
                <p className="font-extrabold leading-tight">{m.title}</p>
                <p className="text-xs font-semibold text-ink-soft">{m.description}</p>
                {m.achieved_at && <p className="text-[0.7rem] font-bold text-ink-soft/80">{formatDate(m.achieved_at)}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl bg-white p-4 text-sm text-ink-soft shadow-soft">No badges yet. Play games, answer the daily question and finish challenges together to earn them.</p>
      )}
    </section>
  )
}
