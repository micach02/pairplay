import { Link } from 'react-router-dom'
import { Camera, CalendarDays, Check, Flame, Gamepad2, Heart, Pencil, Sparkles } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Card, ProgressBar } from '@/components/common/Display'
import MoodPicker from '@/components/profile/MoodPicker'
import ProfileBanner, { Chip } from '@/components/profile/ProfileBanner'
import ProfileTabs from '@/components/profile/ProfileTabs'
import { AboutCard, BadgesEarned, BirthdayNudge, FactsCard, StatTile } from '@/components/profile/ProfileSections'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { fetchStreak } from '@/services/couples/activityService'
import { fetchCoupleStats } from '@/services/games/gameService'
import { daysTogether, formatDate } from '@/utils/dates'
import { activeStatus, hasProfileExtras, profileSteps } from '@/utils/profile'
import { cn } from '@/utils/cn'

/** Your own profile, as a page to look at (not a form). Editing lives at /profile/edit. */
export default function Profile() {
  useDocumentTitle('My profile')
  const { profile } = useAuth()
  const { couple, partner, isConnected } = useCouple()
  const extras = hasProfileExtras(profile)
  const stats = useAsync(fetchCoupleStats, [couple?.id], { enabled: isConnected })
  const streak = useAsync(fetchStreak, [couple?.id], { enabled: isConnected })
  const steps = profileSteps(profile, extras)
  const doneCount = steps.filter((s) => s.done).length
  const name = shownName(profile)
  const aka = profile?.preferred_name && profile.preferred_name !== profile.display_name ? profile.display_name : null

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-4">
      <ProfileTabs />

      <ProfileBanner
        label="Your profile"
        name={name}
        avatarUrl={profile?.avatar_url}
        cover={profile?.cover}
        eyebrow="Your profile"
        subtitle={aka ? `also ${aka} · how you appear to your partner` : 'How you appear to your partner'}
        status={activeStatus(profile)}
        photo={
          <Link to="/profile/edit#photo" aria-label="Change photo" title="Change photo" className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary-600 text-white shadow-glow hover:bg-primary-700">
            <Camera className="h-4 w-4" aria-hidden />
          </Link>
        }
        actions={<Button as={Link} to="/profile/edit" variant="love" icon={Pencil}>Edit profile</Button>}
        chips={
          <>
            {profile?.created_at && <Chip icon={CalendarDays}>Member since {formatDate(profile.created_at)}</Chip>}
            {couple && <Chip icon={Heart} tone="blush">{couple.name}{partner ? ` · with ${shownName(partner)}` : ' · waiting for your partner'}</Chip>}
            {isConnected && couple?.anniversary && daysTogether(couple.anniversary) >= 0 && <Chip icon={Sparkles} tone="primary">{daysTogether(couple.anniversary).toLocaleString()} days together</Chip>}
          </>
        }
      />

      <BirthdayNudge person={profile} name={name} you />

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="order-1 space-y-6 lg:order-2" aria-label="Quick things">
          {doneCount < steps.length && (
            <Card className="border-primary-200 bg-soft-gradient" aria-label="Profile completeness">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg">Make it yours</h2>
                <span className="text-sm font-extrabold text-primary-700">{Math.round((doneCount / steps.length) * 100)}%</span>
              </div>
              <ProgressBar value={doneCount} max={steps.length} label="Profile completeness" className="mt-2" />
              <ul className="mt-3 space-y-2">
                {steps.map((s) => (
                  <li key={s.key}>
                    <Link to={`/profile/edit#${s.field}`} className={cn('flex items-center gap-2 rounded-2xl p-2.5 text-xs font-bold', s.done ? 'bg-success-soft/70 text-success-deep' : 'bg-white text-ink shadow-soft hover:bg-primary-50')}>
                      <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', s.done ? 'bg-success text-white' : 'border border-dashed border-primary-300 text-primary-600')} aria-hidden>
                        {s.done ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3 w-3" />}
                      </span>
                      <span className={s.done ? 'line-through decoration-success/40' : ''}>{s.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {extras && <MoodPicker />}
        </aside>

        <div className="order-2 min-w-0 space-y-6 lg:order-1 lg:col-span-2">
          <AboutCard person={profile} name={name} you />
          <FactsCard person={profile} name={name} you />

          {isConnected && (
            <section aria-label="Your PairPlay story">
              <h2 className="mb-3 text-xl">Your PairPlay story</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatTile icon={CalendarDays} value={profile?.created_at ? Math.max(0, daysTogether(profile.created_at)) : 0} label="days on PairPlay" />
                <StatTile icon={Flame} value={streak.data?.current ?? 0} label="day streak" tone="pink" />
                <StatTile icon={Gamepad2} value={stats.data?.games_played ?? 0} label="games played" />
                <StatTile icon={Sparkles} value={stats.data?.challenges_completed ?? 0} label="challenges done" tone="pink" />
              </ul>
            </section>
          )}

          {isConnected && <BadgesEarned />}

          {isConnected && partner && (
            <Link to="/profile/partner" className="flex items-center justify-between gap-3 rounded-3xl border border-blush-200 bg-gradient-to-r from-blush-50 to-white p-4 shadow-soft hover:brightness-[0.98]">
              <span className="flex items-center gap-3">
                <Avatar name={shownName(partner)} src={partner.avatar_url} size="md" />
                <span>
                  <span className="block font-extrabold">{shownName(partner)}'s profile</span>
                  <span className="block text-sm text-ink-soft">See how they appear to you</span>
                </span>
              </span>
              <span className="text-sm font-bold text-blush-700">View →</span>
            </Link>
          )}
          {couple && !isConnected && (
            <Link to="/pair" className="flex items-center justify-between gap-3 rounded-3xl border border-primary-100 bg-white p-4 shadow-soft hover:bg-primary-50/50">
              <span>
                <span className="block font-extrabold">Couple space</span>
                <span className="block text-sm text-ink-soft">{couple.name} · waiting for your partner</span>
              </span>
              <span className="text-sm font-bold text-primary-700">Manage →</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
