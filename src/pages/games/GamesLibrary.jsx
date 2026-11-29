import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Flame, Search, SearchX, Shuffle, X } from 'lucide-react'
import GameCard from '@/components/games/GameCard'
import { Select, Toggle } from '@/components/common/Input'
import { CardSkeletons, EmptyState, ErrorState } from '@/components/common/Display'
import Button from '@/components/common/Button'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce, useDocumentTitle } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { usePrefs } from '@/contexts/PrefsContext'
import { fetchActiveRooms, listCategories, listGames } from '@/services/games/gameService'
import { ActiveSessions } from '@/components/dashboard/Widgets'
import { FILTERS, SORTS, isBisaya, isNaughty, matchesCategory, matchesFilter, matchesSearch, sortGames } from '@/data/gameFilters'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

/** A horizontally scrolling shelf of games (snap scrolling on touch). */
function Rail({ title, subtitle, games, favorites }) {
  if (!games.length) return null
  return (
    <section aria-label={title} className="space-y-3">
      <div>
        <h2 className="text-xl">{title}</h2>
        {subtitle && <p className="text-sm text-ink-soft">{subtitle}</p>}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {games.map((g) => (
          <div key={g.id} className="w-64 shrink-0 snap-start sm:w-72">
            <GameCard game={g} compact favorite={favorites.isFavorite(g.id)} onToggleFavorite={favorites.toggle} className="h-full" />
          </div>
        ))}
      </div>
    </section>
  )
}

export default function GamesLibrary() {
  useDocumentTitle('Games')
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { show18, setShow18 } = usePrefs()
  const [query, setQuery] = useState(params.get('q') || '')
  const debounced = useDebounce(query, 200)
  const filter = params.get('filter') || 'all'
  const category = params.get('category') || 'all'
  const sort = params.get('sort') || 'featured'

  const games = useAsync(listGames, [])
  const cats = useAsync(listCategories, [])
  const rooms = useAsync(fetchActiveRooms, [])
  const favorites = useFavorites()

  const setParam = (key, value, def) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (!value || value === def) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  // Adults-only games stay out of sight until the couple opts in on this device.
  const pool = useMemo(() => (games.data || []).filter((g) => show18 || !isNaughty(g)), [games.data, show18])
  const adultCount = (games.data || []).filter(isNaughty).length

  const visible = useMemo(
    () => sortGames(pool.filter((g) => matchesFilter(g, filter, favorites.set) && matchesCategory(g, category) && matchesSearch(g, debounced)), sort),
    [pool, filter, category, debounced, sort, favorites.set],
  )

  const filtering = filter !== 'all' || category !== 'all' || Boolean(query) || sort !== 'featured'
  const rails = useMemo(
    () => ({
      bisaya: pool.filter((g) => isBisaya(g) && !isNaughty(g)),
      quick: pool.filter((g) => g.duration_minutes <= 10 && g.engine !== 'challenges' && !isNaughty(g)),
      deep: pool.filter((g) => (g.tags || []).includes('deep') && !isNaughty(g)),
      adults: pool.filter(isNaughty),
    }),
    [pool],
  )

  const surprise = () => {
    const options = pool.filter((g) => g.engine !== 'challenges')
    const g = options[Math.floor(Math.random() * options.length)]
    if (g) navigate(`/games/${g.slug}`)
  }

  return (
    <div className="space-y-8">
      {/* Hero + search */}
      <header className="relative overflow-hidden rounded-4xl bg-brand-gradient p-6 text-white shadow-glow sm:p-8">
        <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/10" aria-hidden />
        <h1 className="text-2xl sm:text-4xl">What shall we play? 🎲</h1>
        <p className="mt-1 text-white/85">Pick something playful, deep or Bisaya-style, or let us surprise you.</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Search games</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search games…"
              className="min-h-12 w-full rounded-2xl border-0 bg-white pl-12 pr-4 text-ink placeholder:text-ink-soft/70 focus:outline-none focus:ring-4 focus:ring-white/40"
            />
          </label>
          <Button variant="white" icon={Shuffle} onClick={surprise}>
            Surprise me
          </Button>
        </div>
      </header>

      {/* Filters */}
      <div className="space-y-3">
        <div role="group" aria-label="Filters" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_94%,transparent)] sm:mx-0 sm:px-0">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setParam('filter', f.value, 'all')}
              aria-pressed={filter === f.value}
              className={cn(
                'min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold transition-colors',
                filter === f.value ? 'border-primary-600 bg-primary-600 text-white' : 'border-primary-100 bg-white text-ink-soft hover:border-primary-300 hover:text-primary-700',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_94%,transparent)] sm:mx-0 sm:px-0">
          {[{ slug: 'all', name: 'All categories', icon: '🎲' }, ...(cats.data || []).filter((c) => show18 || c.slug !== 'init-18')].map((c) => (
            <button
              key={c.slug}
              onClick={() => setParam('category', c.slug, 'all')}
              aria-current={category === c.slug ? 'true' : undefined}
              className={cn(
                'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[0.8rem] font-bold transition-colors',
                category === c.slug ? 'bg-blush-100 text-blush-700' : 'bg-white text-ink-soft shadow-soft hover:bg-primary-50',
              )}
            >
              <span aria-hidden>{c.icon}</span>
              {c.name}
            </button>
          ))}
        </nav>
      </div>

      {games.loading ? (
        <CardSkeletons count={6} />
      ) : games.error ? (
        <ErrorState message={friendlyError(games.error)} onRetry={games.reload} />
      ) : (
        <>
          {!filtering && (
            <div className="space-y-8">
              <ActiveSessions rooms={rooms.data} />
              <Rail title="Bisaya & Pinoy 🌴" subtitle="Fiesta, videoke, lechon, big families and island trips." games={rails.bisaya} favorites={favorites} />
              <Rail title="Quick rounds" subtitle="Ten minutes or less." games={rails.quick} favorites={favorites} />
              <Rail title="Deep & meaningful" subtitle="Slow down and really connect." games={rails.deep} favorites={favorites} />
              {show18 && <Rail title="Init 🔥 Adults only (18+)" subtitle="Flirty games, plus an Intimacy tier that is openly about desire. Consent first, skip anything." games={rails.adults} favorites={favorites} />}
            </div>
          )}

          <section aria-label="All games" className="space-y-4" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-xl">{filtering ? 'Results' : 'All games'}</h2>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-ink-soft">{visible.length} game{visible.length === 1 ? '' : 's'}</span>
                <Select label="Sort by" value={sort} onChange={(e) => setParam('sort', e.target.value, 'featured')} options={SORTS} wrapperClassName="w-44 [&>label]:sr-only" className="!min-h-10 !py-0 text-sm" />
              </div>
            </div>
            {visible.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={filter === 'favorites' ? 'No favorites yet' : 'No games match'}
                description={filter === 'favorites' ? 'Tap the heart on any game to save it here.' : 'Try a different search, filter or category.'}
                action={
                  filtering && (
                    <Button
                      variant="secondary"
                      icon={X}
                      onClick={() => {
                        setQuery('')
                        setParams({}, { replace: true })
                      }}
                    >
                      Clear filters
                    </Button>
                  )
                }
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((g) => (
                  <GameCard key={g.id} game={g} favorite={favorites.isFavorite(g.id)} onToggleFavorite={favorites.toggle} />
                ))}
              </div>
            )}
          </section>

          {adultCount > 0 && (
            <section className={cn('rounded-3xl border p-4 sm:p-5', show18 ? 'border-rose-200 bg-rose-50/60' : 'border-primary-100 bg-white')} aria-label="Adults-only games">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600"><Flame className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <Toggle
                    label={`Show adults-only games (18+) · ${adultCount} games`}
                    description="Flirty games, plus an Intimacy tier that talks openly about sex and desire. Only for couples who are both 18+ and both want it. Every question can be skipped. Hidden by default; remembered on this device."
                    checked={show18}
                    onChange={setShow18}
                  />
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
