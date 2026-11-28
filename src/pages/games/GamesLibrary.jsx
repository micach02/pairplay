import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Gamepad2, Search, SearchX, X } from 'lucide-react'
import GameCard from '@/components/games/GameCard'
import Input, { Select } from '@/components/common/Input'
import { CardSkeletons, EmptyState, ErrorState, PageHeader } from '@/components/common/Display'
import Button from '@/components/common/Button'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce, useDocumentTitle } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { listCategories, listGames } from '@/services/games/gameService'
import { FILTERS, SORTS, matchesCategory, matchesFilter, matchesSearch, sortGames } from '@/data/gameFilters'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

export default function GamesLibrary() {
  useDocumentTitle('Games')
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const debounced = useDebounce(query, 200)
  const filter = params.get('filter') || 'all'
  const category = params.get('category') || 'all'
  const sort = params.get('sort') || 'featured'

  const games = useAsync(listGames, [])
  const cats = useAsync(listCategories, [])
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

  const visible = useMemo(() => {
    const list = (games.data || []).filter((g) => matchesFilter(g, filter, favorites.set) && matchesCategory(g, category) && matchesSearch(g, debounced))
    return sortGames(list, sort)
  }, [games.data, filter, category, debounced, sort, favorites.set])

  const hasActive = filter !== 'all' || category !== 'all' || query

  return (
    <div>
      <PageHeader icon={Gamepad2} title="Games library" subtitle="Pick something playful, deep or delightfully silly." />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <Input
            label="Search games"
            type="search"
            icon={Search}
            placeholder="Try “trivia”, “romantic” or “deep”…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            wrapperClassName="[&>label]:sr-only"
          />
          <Select label="Sort by" value={sort} onChange={(e) => setParam('sort', e.target.value, 'featured')} options={SORTS} wrapperClassName="[&>label]:sr-only" />
        </div>

        <div role="group" aria-label="Filters" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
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

        <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {[{ slug: 'all', name: 'All categories', icon: '🎲' }, ...(cats.data || [])].map((c) => (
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

      <div className="mt-6" aria-live="polite">
        {games.loading ? (
          <CardSkeletons count={6} />
        ) : games.error ? (
          <ErrorState message={friendlyError(games.error)} onRetry={games.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={filter === 'favorites' ? 'No favorites yet' : 'No games match'}
            description={filter === 'favorites' ? 'Tap the heart on any game to save it here.' : 'Try a different search, filter or category.'}
            action={
              hasActive && (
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
          <>
            <p className="mb-3 text-sm font-semibold text-ink-soft">
              {visible.length} game{visible.length === 1 ? '' : 's'}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((g) => (
                <GameCard key={g.id} game={g} favorite={favorites.isFavorite(g.id)} onToggleFavorite={favorites.toggle} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
