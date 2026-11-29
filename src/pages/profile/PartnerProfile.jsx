import { Link } from 'react-router-dom'
import { CalendarDays, CalendarHeart, Flame, Gamepad2, Heart, Lock, Mail, MessageCircleQuestion, Quote, Sparkles, Trophy, Users } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import ProfileTabs from '@/components/profile/ProfileTabs'
import Avatar from '@/components/common/Avatar'
import { Card, Skeleton } from '@/components/common/Display'
import { shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { fetchStreak } from '@/services/couples/activityService'
import { fetchCoupleStats } from '@/services/games/gameService'
import { daysTogether, formatDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

function Stat({ icon: Icon, value, label, tone = 'primary' }) {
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

function PartnerContent() {
  const { couple, partner, partnerOnline } = useCouple()
  const name = shownName(partner)
  useDocumentTitle(`${name}'s profile`)
  const stats = useAsync(fetchCoupleStats, [couple.id])
  const streak = useAsync(fetchStreak, [couple.id])
  const days = daysTogether(couple.anniversary)
  const aka = partner.preferred_name && partner.preferred_name !== partner.display_name ? partner.display_name : null
  const s = stats.data

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ProfileTabs />

      <section className="overflow-hidden rounded-4xl bg-white shadow-soft" aria-label={`${name}'s profile`}>
        <div className="relative h-28 overflow-hidden bg-love-gradient sm:h-32">
          <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/15" aria-hidden />
          <div className="pointer-events-none absolute -bottom-12 left-1/4 h-32 w-32 rounded-full bg-primary-400/30" aria-hidden />
        </div>
        <div className="-mt-12 flex flex-wrap items-end gap-4 px-6 pb-5">
          <span className="block shrink-0 rounded-full bg-white p-1 shadow-card">
            <Avatar name={name} src={partner.avatar_url} size="xl" online={partnerOnline} />
          </span>
          <div className="min-w-0 flex-1 pt-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-blush-600">Your partner</p>
            <h1 className="truncate text-3xl">{name}</h1>
            <p className="mt-0.5 text-sm font-semibold text-ink-soft">
              <span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full align-middle', partnerOnline ? 'bg-success' : 'bg-gray-400')} aria-hidden />
              {partnerOnline ? 'Online now' : 'Offline right now'}
              {aka && <span className="text-ink-soft/80"> · also {aka}</span>}
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2 border-t border-primary-100 px-6 py-4 text-xs font-bold text-ink-soft">
          {partner.created_at && <li className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> On PairPlay since {formatDate(partner.created_at)}</li>}
          {partner.joined_at && <li className="inline-flex items-center gap-1.5 rounded-full bg-blush-50 px-3 py-1.5 text-blush-700"><Heart className="h-3.5 w-3.5" aria-hidden /> {partner.role === 'owner' ? 'Created' : 'Joined'} {couple.name} on {formatDate(partner.joined_at)}</li>}
          {days !== null && days >= 0 && <li className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-primary-700"><CalendarHeart className="h-3.5 w-3.5" aria-hidden /> {days.toLocaleString()} days with you</li>}
        </ul>
      </section>

      <Card className="relative overflow-hidden bg-gradient-to-br from-blush-50 to-white">
        <Quote className="pointer-events-none absolute -right-2 -top-2 h-24 w-24 rotate-12 text-blush-200/60" aria-hidden />
        <h2 className="relative text-lg">About {name}</h2>
        {partner.bio?.trim() ? (
          <p className="relative mt-2 whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed">{partner.bio}</p>
        ) : (
          <p className="relative mt-2 text-sm text-ink-soft">{name} hasn't written a bio yet. Maybe ask them what they'd put there? <Link to="/notes" className="font-bold text-primary-700 underline">Send a love note</Link></p>
        )}
      </Card>

      <section aria-label={`You and ${name}`}>
        <h2 className="mb-3 text-xl">You &amp; {name}</h2>
        {stats.loading && !s ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat icon={Flame} value={streak.data?.current ?? 0} label="day streak" tone="pink" />
            <Stat icon={Gamepad2} value={s?.games_played ?? 0} label="games played together" />
            <Stat icon={Trophy} value={`${s?.my_wins ?? 0} – ${s?.partner_wins ?? 0}`} label={`wins: you vs ${name}`} />
            <Stat icon={Sparkles} value={s?.challenges_completed ?? 0} label="challenges done" tone="pink" />
          </ul>
        )}
        <p className="mt-2 text-xs text-ink-soft">Friendly and optional. It's all just for fun 💜</p>
      </section>

      <nav aria-label={`Things to do with ${name}`} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [Mail, 'Send a love note', '/notes'],
          [Gamepad2, 'Play a game', '/games'],
          [MessageCircleQuestion, 'Daily question', '/daily'],
          [Users, 'Our couple space', '/pair'],
        ].map(([Icon, label, to]) => (
          <Link key={to} to={to} className="flex flex-col items-center gap-2 rounded-3xl bg-white p-4 text-center text-sm font-extrabold shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-600"><Icon className="h-5 w-5" aria-hidden /></span>
            {label}
          </Link>
        ))}
      </nav>

      <p className="flex items-start gap-2 rounded-2xl bg-white/70 p-3 text-xs font-semibold text-ink-soft">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>You see what {name} chose to share with you: their name, photo and bio. Their email, settings and everything else stay private.</span>
      </p>
    </div>
  )
}

export default function PartnerProfile() {
  return (
    <RequireCouple feature="Your partner's profile">
      <PartnerContent />
    </RequireCouple>
  )
}
