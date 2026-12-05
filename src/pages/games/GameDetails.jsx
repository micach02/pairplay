import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Flame, Globe2, Heart, Languages, Lock, Play, Smartphone, Users } from 'lucide-react'
import GameArt from '@/components/games/GameArt'
import CustomQuestions from '@/components/games/CustomQuestions'
import { GuideBody, SafetyNote } from '@/components/multiplayer/Guide'
import Button from '@/components/common/Button'
import Input, { Select } from '@/components/common/Input'
import { Badge, Card, ErrorState, Skeleton } from '@/components/common/Display'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle, useMediaQuery } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { useCouple } from '@/contexts/CoupleContext'
import { shownName } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { getGame, listQuestionCategories } from '@/services/games/gameService'
import { createRoom } from '@/services/multiplayer/roomService'
import { isBisaya, isExplicit, isNaughty } from '@/data/gameFilters'
import { friendlyError } from '@/utils/errors'
import { guideFor } from '@/utils/guide'
import { cn } from '@/utils/cn'

const TIMERS = [
  { value: '0', label: 'No timer' },
  { value: '15', label: '15 seconds' },
  { value: '20', label: '20 seconds' },
  { value: '30', label: '30 seconds' },
  { value: '45', label: '45 seconds' },
  { value: '60', label: '60 seconds' },
]
const CUSTOM_ENGINES = ['guess_subject', 'compare_judge', 'truth_dare', 'open_share']
const NO_TIMER_ENGINES = ['truth_dare', 'open_share', 'profile_quiz', 'compare_judge']
const titleCase = (s) => s.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

function ModeCard({ active, disabled, icon: Icon, title, text, onClick, note }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-3xl border-2 p-4 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60',
        active ? 'border-primary-600 bg-primary-50 shadow-soft' : 'border-primary-100 bg-white hover:border-primary-300',
      )}
    >
      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', active ? 'bg-primary-600 text-white' : 'bg-primary-100 text-primary-700')}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-extrabold">{title}</span>
        <span className="block text-sm text-ink-soft">{text}</span>
        {note && <span className="mt-0.5 block text-xs font-bold text-warning-deep">{note}</span>}
      </span>
    </button>
  )
}

function Step({ n, title, children }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-base">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-xs font-extrabold text-primary-700" aria-hidden>{n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

export default function GameDetails() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const { isConnected, partner, partnerOnline } = useCouple()
  const favorites = useFavorites()

  const game = useAsync(() => getGame(slug), [slug])
  const g = game.data
  useDocumentTitle(g?.title)
  const cats = useAsync(() => listQuestionCategories(g.id), [g?.id], { enabled: Boolean(g) && g.engine !== 'challenges' })

  const supportsLdr = g?.supported_modes?.includes('ldr')
  const supportsTogether = g?.supported_modes?.includes('together')
  const [pickedMode, setMode] = useState(null)
  const [length, setLength] = useState('standard')
  const [timer, setTimer] = useState('')
  const [category, setCategory] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [guestName, setGuestName] = useState('')
  const [adultOk, setAdultOk] = useState(false)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (g) setTimer(String(g.timer_seconds ?? 0))
  }, [g])
  useEffect(() => {
    if (partner && !guestName) setGuestName(shownName(partner))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner])

  // Default to long-distance when the couple is connected; derived at render so it can't race the data loading.
  const mode = pickedMode ?? (isConnected && supportsLdr ? 'ldr' : supportsTogether ? 'together' : null)

  const presets = useMemo(() => {
    const d = Number(g?.default_rounds) || 10
    const dur = Number(g?.duration_minutes) || 10
    const mk = (key, label, rounds) => ({ key, label, rounds, minutes: Math.max(3, Math.round((dur * rounds) / d)) })
    return [mk('quick', 'Quick', Math.max(3, Math.round(d / 2))), mk('standard', 'Standard', d), mk('long', 'Long', Math.min(30, Math.round(d * 1.6)))]
  }, [g])

  if (game.loading) return <Skeleton className="h-96 w-full rounded-4xl" />
  if (game.error) return <ErrorState message={friendlyError(game.error)} onRetry={game.reload} />
  if (!g) return <ErrorState title="Game not found" message="This game may have been retired." onRetry={() => navigate('/games')} />

  const isChallenges = g.engine === 'challenges'
  const naughty = isNaughty(g)
  const explicit = isExplicit(g)
  const instructions = g.instructions.split('\n').filter(Boolean)
  const rounds = presets.find((p) => p.key === length)?.rounds ?? g.default_rounds
  const timed = !NO_TIMER_ENGINES.includes(g.engine)
  const canStart = Boolean(mode) && (mode !== 'ldr' || isConnected) && (!naughty || adultOk)

  const start = async () => {
    setCreating(true)
    try {
      const settings = { rounds }
      if (timed) settings.timer = Number(timer)
      if (category !== 'all') settings.category = category
      if (g.engine === 'truth_dare' && difficulty !== 'all') settings.difficulty = difficulty
      const { code } = await createRoom({ gameId: g.id, mode, settings, guestName: mode === 'together' ? guestName.trim() || null : null })
      navigate(`/room/${code}`)
    } catch (e) {
      toast.error(friendlyError(e))
      setCreating(false)
    }
  }

  const startButton = (
    <Button size="lg" variant={naughty ? 'love' : 'love'} full icon={Play} loading={creating} disabled={!canStart} onClick={start}>
      {mode === 'ldr' ? 'Create room & invite' : 'Start game'}
    </Button>
  )

  return (
    <div className="space-y-6">
      <Link to="/games" className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-soft hover:text-primary-700">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All games
      </Link>

      <div className="overflow-hidden rounded-4xl border border-primary-100 bg-white shadow-soft">
        <div className="relative h-40 sm:h-52">
          <GameArt game={g} emojiClass="text-8xl" />
          <button
            onClick={() => favorites.toggle(g.id)}
            aria-pressed={favorites.isFavorite(g.id)}
            aria-label={favorites.isFavorite(g.id) ? 'Remove from favorites' : 'Add to favorites'}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-blush-500 shadow-soft hover:scale-105"
          >
            <Heart className={cn('h-5 w-5', favorites.isFavorite(g.id) && 'fill-blush-500')} />
          </button>
        </div>
        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            {naughty && <Badge tone="red" icon={Flame} className="bg-rose-600 text-white">{explicit ? '18+ explicit' : '18+ adults only'}</Badge>}
            {isBisaya(g) && <Badge tone="amber">🌴 Bisaya & Pinoy</Badge>}
            {g.category && <Badge>{g.category.icon} {g.category.name}</Badge>}
            <Badge tone={g.difficulty === 'easy' ? 'green' : g.difficulty === 'medium' ? 'amber' : 'pink'}>{g.difficulty}</Badge>
            <Badge tone="gray" icon={Users}>{g.min_players === g.max_players ? g.max_players : `${g.min_players}–${g.max_players}`} players</Badge>
            <Badge tone="gray" icon={Clock}>~{g.duration_minutes} min</Badge>
          </div>
          <h1 className="mt-3 text-3xl sm:text-4xl">{g.title}</h1>
          <p className="mt-2 max-w-2xl text-lg text-ink-soft">{g.description}</p>
          {!isChallenges && (
            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="At a glance">
              {[
                ['Players', g.min_players === g.max_players ? `${g.max_players}` : `${g.min_players}–${g.max_players}`, '👥'],
                ['Time', `~${g.duration_minutes} min`, '⏱️'],
                ['Rounds', `${g.default_rounds}`, '🔁'],
                ['Modes', [supportsLdr && 'Long-distance', supportsTogether && 'Together'].filter(Boolean).join(' · ') || '-', '🎮'],
              ].map(([label, value, icon]) => (
                <div key={label} className="rounded-2xl bg-canvas p-3">
                  <dt className="text-xs font-bold text-ink-soft"><span aria-hidden>{icon}</span> {label}</dt>
                  <dd className="mt-0.5 text-sm font-extrabold leading-snug">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <h2 className="text-xl">How to play</h2>
            {guideFor(g) ? (
              <div className="mt-4 space-y-3">
                <SafetyNote game={g} />
                <GuideBody game={g} together={mode === 'together'} />
              </div>
            ) : (
              <ol className="mt-4 space-y-3">
                {instructions.map((line, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-extrabold text-primary-800" aria-hidden>{i + 1}</span>
                    <span className="pt-1 leading-relaxed text-ink">{line.replace(/^\d+\.\s*/, '')}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-4 rounded-2xl bg-soft-gradient p-3 text-sm font-semibold text-primary-800">💬 Skip any question or dare at any time. No penalty, ever.</p>
            {isBisaya(g) && (
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-warning-soft p-3 text-sm font-semibold text-warning-deep">
                <Languages className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>Made with Visayan flavor. Short tips under some questions explain local terms like kamayan or pasalubong. You can hide tips in <Link to="/settings" className="underline">Settings</Link>.</span>
              </p>
            )}
          </Card>
          {CUSTOM_ENGINES.includes(g.engine) && <CustomQuestions game={g} />}
        </div>

        <div className="lg:col-span-2">
          <Card className="space-y-6 lg:sticky lg:top-24">
            {isChallenges ? (
              <>
                <h2 className="text-xl">Ready?</h2>
                <p className="text-sm text-ink-soft">Challenges live on their own board, with daily and weekly missions you can complete together or apart.</p>
                <Button as={Link} to={g.route || '/challenges'} size="lg" variant="love" full icon={Play}>
                  Open challenges
                </Button>
              </>
            ) : (
              <>
                <h2 className="text-xl">Set up your game</h2>

                <Step n={1} title="Who's playing?">
                  <div role="radiogroup" aria-label="Playing mode" className="grid gap-3">
                    {supportsLdr && (
                      <ModeCard
                        icon={Globe2}
                        title="Long-distance"
                        text="Two devices, one live room. Share a link."
                        active={mode === 'ldr'}
                        disabled={!isConnected}
                        note={!isConnected ? 'Connect with your partner to unlock' : partnerOnline ? '🟢 Partner is online' : 'Partner is offline right now'}
                        onClick={() => setMode('ldr')}
                      />
                    )}
                    {supportsTogether && <ModeCard icon={Smartphone} title="Together" text="One device, pass the phone. No second account needed." active={mode === 'together'} onClick={() => setMode('together')} />}
                  </div>
                  {!isConnected && (
                    <p className="flex items-start gap-2 text-sm text-ink-soft">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span><Link to="/pair" className="font-bold text-primary-700 underline">Pair up</Link> to play across two devices.</span>
                    </p>
                  )}
                  {mode === 'together' && <Input label="Second player's name" value={guestName} onChange={(e) => setGuestName(e.target.value)} maxLength={40} placeholder="Partner" hint="Shown on the scoreboard. No account needed." />}
                </Step>

                <Step n={2} title="How long?">
                  <div role="radiogroup" aria-label="Game length" className="grid grid-cols-3 gap-2">
                    {presets.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        role="radio"
                        aria-checked={length === p.key}
                        onClick={() => setLength(p.key)}
                        className={cn('rounded-2xl border-2 px-2 py-3 text-center transition-colors', length === p.key ? 'border-primary-600 bg-primary-50' : 'border-primary-100 bg-white hover:border-primary-300')}
                      >
                        <span className="block font-extrabold">{p.label}</span>
                        <span className="block text-xs font-semibold text-ink-soft">{p.rounds} {g.engine === 'truth_dare' ? 'turns' : 'rounds'} · ~{p.minutes} min</span>
                      </button>
                    ))}
                  </div>
                  {g.engine === 'trivia' && <Select label="Time per question" value={timer} onChange={(e) => setTimer(e.target.value)} options={TIMERS} />}
                </Step>

                {(timed && g.engine !== 'trivia') || (g.engine !== 'profile_quiz' && cats.data?.length > 1) || g.engine === 'truth_dare' ? (
                  <details className="group rounded-2xl bg-canvas p-3">
                    <summary className="cursor-pointer text-sm font-extrabold text-primary-700">More options</summary>
                    <div className="mt-3 space-y-3">
                      {timed && g.engine !== 'trivia' && <Select label="Timer" value={timer} onChange={(e) => setTimer(e.target.value)} options={TIMERS} />}
                      {g.engine !== 'profile_quiz' && cats.data?.length > 1 && (
                        <Select label="Topic" value={category} onChange={(e) => setCategory(e.target.value)} options={[{ value: 'all', label: 'Everything' }, ...cats.data.map((c) => ({ value: c, label: titleCase(c) }))]} />
                      )}
                      {g.engine === 'truth_dare' && (
                        <Select label="Spice level" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} options={[{ value: 'all', label: 'Mixed' }, { value: 'easy', label: 'Easy & sweet' }, { value: 'medium', label: 'A little bolder' }, { value: 'spicy', label: 'Spicy' }]} />
                      )}
                    </div>
                  </details>
                ) : null}

                {naughty && (
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm">
                    <input type="checkbox" checked={adultOk} onChange={(e) => setAdultOk(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-rose-300 text-rose-600 focus:ring-rose-300" />
                    <span>
                      {explicit ? (
                        <>
                          <strong>We are both adults (18+) and we both want to play this.</strong> It talks openly about sex and desire. Either of us can skip a question or stop the game at any time, without explaining, and what we share stays between us.
                        </>
                      ) : (
                        <>
                          <strong>We are both 18+ and comfortable playing this.</strong> It's flirty and playful, and either of us can skip anything at any time.
                        </>
                      )}
                    </span>
                  </label>
                )}

                {isDesktop && startButton}
              </>
            )}
          </Card>
        </div>
      </div>

      {/* Phone: keep the main action reachable above the bottom navigation */}
      {!isChallenges && !isDesktop && (
        <div className="sticky bottom-[4.75rem] z-20 -mx-4 bg-gradient-to-t from-canvas via-canvas/95 to-transparent px-4 pb-2 pt-4">{startButton}</div>
      )}
    </div>
  )
}
