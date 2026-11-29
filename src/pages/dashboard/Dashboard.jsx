import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarHeart, Flame, Heart, HeartHandshake, MessageCircleQuestion, Play, Shuffle, UserPlus, Users } from 'lucide-react'
import { AvatarPair } from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Badge, Card, CardSkeletons, EmptyState } from '@/components/common/Display'
import Hero, { HeroChip } from '@/components/common/Hero'
import GameCard from '@/components/games/GameCard'
import {
  ActiveSessions, ActivityFeed, BadgesCard, DailyChallengeCard, DailyQuestionCard, GettingStarted, OccasionBanner, RecentGames, SectionTitle, StatsCard, StreakCard, UpcomingCard,
} from '@/components/dashboard/Widgets'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple, statusLabel } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { fetchActiveRooms, fetchCoupleStats, fetchGameHistory, listGames } from '@/services/games/gameService'
import { createRoom } from '@/services/multiplayer/roomService'
import { fetchChallenges, fetchDailyState, fetchEvents, fetchStreak, refreshMilestones } from '@/services/couples/activityService'
import { upcomingMilestones } from '@/utils/milestones'
import { birthdayEvents } from '@/utils/profile'
import { daysTogether, greeting } from '@/utils/dates'
import { useLocalStorage } from '@/hooks/useMisc'
import { isBisaya, isNaughty } from '@/data/gameFilters'
import { friendlyError } from '@/utils/errors'

function MainAction({ icon: Icon, label, hint, onClick, to, tone = 'white', loading }) {
  const cls = {
    white: 'bg-white text-ink hover:bg-primary-50',
    love: 'bg-love-gradient text-white shadow-glow hover:brightness-105',
    primary: 'bg-primary-600 text-white hover:bg-primary-700',
  }[tone]
  const Tag = to ? Link : 'button'
  return (
    <Tag
      to={to}
      onClick={onClick}
      disabled={loading}
      className={`flex min-h-24 flex-col items-start justify-between gap-2 rounded-3xl border border-primary-100/70 p-4 text-left shadow-soft transition-all active:scale-[0.98] disabled:opacity-60 ${cls}`}
    >
      <Icon className="h-6 w-6" aria-hidden />
      <span>
        <span className="block text-base font-extrabold leading-tight">{label}</span>
        <span className={`block text-xs font-semibold ${tone === 'white' ? 'text-ink-soft' : 'text-white/85'}`}>{hint}</span>
      </span>
    </Tag>
  )
}

export default function Dashboard() {
  useDocumentTitle('Dashboard')
  const { profile } = useAuth()
  const { couple, status, partner, partnerOnline, isConnected, loading: coupleLoading } = useCouple()
  const toast = useToast()
  const navigate = useNavigate()
  const favorites = useFavorites()
  const [quickBusy, setQuickBusy] = useState(false)
  const [onboardingHidden, setOnboardingHidden] = useLocalStorage('pp_onboarding_hidden', false)

  const hasCouple = Boolean(couple)
  const shared = isConnected                                  // the shared space only exists once the partner has joined
  const games = useAsync(listGames, [])
  const rooms = useAsync(fetchActiveRooms, [])
  const history = useAsync(() => fetchGameHistory(10), [])
  const daily = useAsync(fetchDailyState, [couple?.id, shared], { enabled: shared })
  const challenges = useAsync(fetchChallenges, [couple?.id, shared], { enabled: shared })
  const streak = useAsync(fetchStreak, [couple?.id, shared], { enabled: shared })
  const milestones = useAsync(refreshMilestones, [couple?.id, shared], { enabled: shared })
  const stats = useAsync(fetchCoupleStats, [couple?.id, shared], { enabled: shared })
  const events = useAsync(() => fetchEvents(couple.id), [couple?.id, shared], { enabled: shared })

  const birthdays = useMemo(() => birthdayEvents([
    { id: profile?.id, name: shownName(profile), birthday: profile?.birthday, you: true },
    ...(shared && partner ? [{ id: partner.id, name: shownName(partner), birthday: partner.birthday }] : []),
  ]), [profile, partner, shared])
  const upcoming = useMemo(() => upcomingMilestones({ anniversary: couple?.anniversary, events: [...(events.data || []), ...birthdays] }), [couple?.anniversary, events.data, birthdays])

  // Adults-only games are never surfaced automatically (featured, quick game); they live in the library behind an opt-in.
  const roomGames = (games.data || []).filter((g) => g.engine !== 'challenges' && !isNaughty(g))
  const featured = roomGames.filter((g) => g.is_featured && !isBisaya(g)).slice(0, 3)
  const bisayaGames = roomGames.filter(isBisaya).slice(0, 3)
  const favGames = (games.data || []).filter((g) => favorites.set.has(g.id)).slice(0, 3)

  const quickGame = async () => {
    if (!roomGames.length) return toast.info('Games are still loading, try again in a second.')
    setQuickBusy(true)
    try {
      const g = roomGames[Math.floor(Math.random() * roomGames.length)]
      const live = isConnected && partnerOnline
      if (isConnected && !partnerOnline) toast.info(`${shownName(partner)} is offline, so we started a Together game. Invite them from the game's page for long-distance.`)
      const { code } = await createRoom({
        gameId: g.id,
        mode: live ? 'ldr' : 'together',
        settings: { rounds: Math.min(g.default_rounds, 6) },
        guestName: partner ? shownName(partner) : null,
      })
      navigate(`/room/${code}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setQuickBusy(false)
    }
  }

  const displayName = shownName(profile)

  return (
    <div className="space-y-8">
      {/* Greeting + couple status */}
      <Hero
        eyebrow={`${greeting()},`}
        title={`${displayName} 👋`}
        aria-label="Welcome"
        aside={
          <AvatarPair
            size="lg"
            a={{ name: displayName, src: profile?.avatar_url, online: true }}
            b={partner ? { name: shownName(partner), src: partner.avatar_url, online: partnerOnline } : null}
          />
        }
      >
        <Badge tone="white">
          <span className={`h-2 w-2 rounded-full ${status === 'connected' ? (partnerOnline ? 'bg-success' : 'bg-gray-400') : 'bg-warning'}`} aria-hidden />
          {statusLabel(status, partnerOnline)}
        </Badge>
        {couple?.name && status !== 'not_connected' && <Badge tone="white">💜 {couple.name}</Badge>}
        {isConnected && (streak.data?.current ?? 0) > 0 && <HeroChip icon={Flame}>{streak.data.current}-day streak</HeroChip>}
        {isConnected && couple?.anniversary && <HeroChip icon={CalendarHeart}>{daysTogether(couple.anniversary).toLocaleString()} days together</HeroChip>}
      </Hero>

      {isConnected && <OccasionBanner occasion={challenges.data?.occasion} />}

      {/* Main actions */}
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MainAction icon={Users} label="Play together" hint="Browse all games" to="/games" tone="love" />
        {isConnected ? (
          <MainAction icon={HeartHandshake} label="Our space" hint="Manage your couple" to="/pair" />
        ) : (
          <MainAction icon={UserPlus} label="Invite partner" hint={status === 'invitation_pending' ? 'Share your code' : 'Create a couple space'} to="/pair" />
        )}
        <MainAction icon={Shuffle} label="Quick game" hint="Surprise me!" onClick={quickGame} loading={quickBusy} tone="primary" />
        <MainAction icon={MessageCircleQuestion} label="Daily question" hint="Answer & reveal" to="/daily" />
      </section>

      {/* First-run checklist (hides itself once everything is done, or when dismissed) */}
      {!onboardingHidden && !coupleLoading && !history.loading && (!shared || !daily.loading) && (() => {
        const steps = [
          { label: 'Create your couple space', hint: 'A private home for the two of you.', to: '/pair', cta: 'Create', done: hasCouple },
          { label: 'Connect your partner', hint: 'Share your invitation link or code.', to: '/pair', cta: 'Invite', done: isConnected },
          { label: 'Play your first game', hint: 'Together mode works on one phone.', to: '/games', cta: 'Pick a game', done: (history.data?.length ?? 0) > 0 },
          { label: "Answer today's question", hint: 'Reveal answers once you both reply.', to: '/daily', cta: 'Answer', done: Boolean(daily.data?.my_answer) || (streak.data?.total_days ?? 0) > 0 },
        ]
        return steps.every((s) => s.done) ? null : <GettingStarted steps={steps} onDismiss={() => setOnboardingHidden(true)} />
      })()}

      {/* Pairing prompt or daily rhythm */}
      {!coupleLoading && !hasCouple ? (
        <Card className="flex flex-col items-center gap-3 bg-soft-gradient text-center sm:flex-row sm:text-left">
          <span className="text-5xl" aria-hidden>💞</span>
          <div className="flex-1">
            <h2 className="text-xl">Connect with your partner</h2>
            <p className="text-sm text-ink-soft">Unlock live long-distance games, daily questions, love notes, memories and more. You can still play Together mode on one device right now.</p>
          </div>
          <Button as={Link} to="/pair" variant="love">Set up couple space</Button>
        </Card>
      ) : hasCouple && !shared ? (
        <Card className="flex flex-col items-center gap-3 bg-soft-gradient text-center sm:flex-row sm:text-left" data-testid="pending-card">
          <span className="text-5xl" aria-hidden>⏳</span>
          <div className="flex-1">
            <h2 className="text-xl">Waiting for your partner</h2>
            <p className="text-sm text-ink-soft">Daily questions, challenges, love notes, memories and the calendar unlock the moment your partner accepts your invitation. You can already play Together mode on one device.</p>
          </div>
          <Button as={Link} to="/pair" variant="love">Share my invitation</Button>
        </Card>
      ) : (
        <section aria-label="Today" className="grid gap-4 md:grid-cols-3">
          <StreakCard streak={streak.data} loading={streak.loading || coupleLoading} completed={stats.data?.challenges_completed} />
          <DailyQuestionCard state={daily.data} loading={daily.loading || coupleLoading} />
          <DailyChallengeCard data={challenges.data} loading={challenges.loading || coupleLoading} />
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <ActiveSessions rooms={rooms.data} />

          {bisayaGames.length > 0 && (
            <section aria-label="Bisaya and Pinoy games">
              <SectionTitle title="Bisaya & Pinoy 🌴" to="/games?filter=bisaya" icon={Play} />
              <div className="grid gap-4 sm:grid-cols-3">
                {bisayaGames.map((g) => (
                  <GameCard key={g.id} game={g} compact favorite={favorites.isFavorite(g.id)} onToggleFavorite={favorites.toggle} />
                ))}
              </div>
            </section>
          )}

          <section aria-label="Featured games">
            <SectionTitle title="Featured games" to="/games" icon={Play} />
            {games.loading ? (
              <CardSkeletons count={3} className="lg:grid-cols-3" />
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                {featured.map((g) => (
                  <GameCard key={g.id} game={g} compact favorite={favorites.isFavorite(g.id)} onToggleFavorite={favorites.toggle} />
                ))}
              </div>
            )}
          </section>

          <RecentGames history={history.data} loading={history.loading} />

          <section aria-label="Favorite games">
            <SectionTitle title="Your favorites" to="/favorites" icon={Heart} />
            {favGames.length ? (
              <div className="grid gap-4 sm:grid-cols-3">
                {favGames.map((g) => (
                  <GameCard key={g.id} game={g} compact favorite onToggleFavorite={favorites.toggle} />
                ))}
              </div>
            ) : (
              <EmptyState emoji="💜" title="No favorites yet" description="Tap the heart on a game to keep it handy." className="py-8" />
            )}
          </section>
        </div>

        <aside className="space-y-5" aria-label="Couple overview">
          {shared && <UpcomingCard items={upcoming} />}
          {shared && <StatsCard stats={stats.data} />}
          {shared && <BadgesCard milestones={milestones.data} />}
          {shared && <ActivityFeed history={history.data} challengeHistory={challenges.data?.history} milestones={milestones.data} />}
        </aside>
      </div>
    </div>
  )
}
