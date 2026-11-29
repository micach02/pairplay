import { Link } from 'react-router-dom'
import { CalendarDays, CalendarHeart, Flame, Gamepad2, Heart, Lock, Mail, MessageCircleQuestion, Sparkles, Trophy, Users } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import ProfileBanner, { Chip } from '@/components/profile/ProfileBanner'
import ProfileTabs from '@/components/profile/ProfileTabs'
import { AboutCard, BadgesEarned, BirthdayNudge, FactsCard, LoveLanguageCard, StatTile } from '@/components/profile/ProfileSections'
import { Skeleton } from '@/components/common/Display'
import { shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { fetchStreak } from '@/services/couples/activityService'
import { fetchCoupleStats } from '@/services/games/gameService'
import { daysTogether, formatDate } from '@/utils/dates'
import { activeStatus } from '@/utils/profile'
import { cn } from '@/utils/cn'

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
    <div className="mx-auto max-w-4xl space-y-6 pb-4">
      <ProfileTabs />

      <ProfileBanner
        name={name}
        avatarUrl={partner.avatar_url}
        cover={partner.cover}
        online={partnerOnline}
        eyebrow="Your partner"
        eyebrowClass="text-blush-600"
        subtitle={
          <>
            <span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full align-middle', partnerOnline ? 'bg-success' : 'bg-gray-400')} aria-hidden />
            {partnerOnline ? 'Online now' : 'Offline right now'}
            {aka && <span className="text-ink-soft/80"> · also {aka}</span>}
          </>
        }
        status={activeStatus(partner)}
        chips={
          <>
            {partner.created_at && <Chip icon={CalendarDays}>On PairPlay since {formatDate(partner.created_at)}</Chip>}
            {partner.joined_at && <Chip icon={Heart} tone="blush">{partner.role === 'owner' ? 'Created' : 'Joined'} {couple.name} on {formatDate(partner.joined_at)}</Chip>}
            {days !== null && days >= 0 && <Chip icon={CalendarHeart} tone="primary">{days.toLocaleString()} days with you</Chip>}
          </>
        }
      />

      <BirthdayNudge person={partner} name={name} />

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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <AboutCard person={partner} name={name} />
          <FactsCard person={partner} name={name} />
          <section aria-label={`You and ${name}`}>
            <h2 className="mb-3 text-xl">You &amp; {name}</h2>
            {stats.loading && !s ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatTile icon={Flame} value={streak.data?.current ?? 0} label="day streak" tone="pink" />
                <StatTile icon={Gamepad2} value={s?.games_played ?? 0} label="games played together" />
                <StatTile icon={Trophy} value={`${s?.my_wins ?? 0} – ${s?.partner_wins ?? 0}`} label={`wins: you vs ${name}`} />
                <StatTile icon={Sparkles} value={s?.challenges_completed ?? 0} label="challenges done" tone="pink" />
              </ul>
            )}
            <p className="mt-2 text-xs text-ink-soft">Friendly and optional. It's all just for fun 💜</p>
          </section>
          <BadgesEarned />
        </div>

        <aside className="space-y-6" aria-label={`More about ${name}`}>
          <LoveLanguageCard person={partner} name={name} />
          <p className="flex items-start gap-2 rounded-2xl bg-white/70 p-3 text-xs font-semibold text-ink-soft">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>You see what {name} chose to share with you: their name, photo, bio, mood and favorites. Their email, settings and everything else stay private.</span>
          </p>
        </aside>
      </div>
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
