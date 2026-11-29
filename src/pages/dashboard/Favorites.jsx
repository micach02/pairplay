import { Link } from 'react-router-dom'
import { Heart, Mail, Image as ImageIcon } from 'lucide-react'
import GameCard from '@/components/games/GameCard'
import Button from '@/components/common/Button'
import { Card, CardSkeletons, EmptyState, PageHeader, Skeleton } from '@/components/common/Display'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { useCouple } from '@/contexts/CoupleContext'
import { listGames } from '@/services/games/gameService'
import { fetchNotes } from '@/services/couples/activityService'
import { listMemories } from '@/services/storage/memoryService'
import { formatDate } from '@/utils/dates'

/** Everything you've starred: games, love notes and memories. */
export default function Favorites() {
  useDocumentTitle('Favorites')
  const { couple, isConnected } = useCouple()
  const favorites = useFavorites()
  const games = useAsync(listGames, [])
  const notes = useAsync(() => fetchNotes(couple.id), [couple?.id], { enabled: isConnected })
  const memories = useAsync(() => listMemories(couple.id), [couple?.id], { enabled: isConnected })

  const favGames = (games.data || []).filter((g) => favorites.set.has(g.id))
  const favNotes = (notes.data || []).filter((n) => n.is_favorite)
  const favMemories = (memories.data || []).filter((m) => m.is_favorite)

  return (
    <div className="space-y-10">
      <PageHeader icon={Heart} title="Favorites" subtitle="Your treasured games, notes and memories in one place." />

      <section aria-label="Favorite games">
        <h2 className="mb-3 text-xl">Games</h2>
        {games.loading || favorites.loading ? (
          <CardSkeletons count={3} />
        ) : favGames.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {favGames.map((g) => (
              <GameCard key={g.id} game={g} favorite onToggleFavorite={favorites.toggle} />
            ))}
          </div>
        ) : (
          <EmptyState emoji="🎲" title="No favorite games yet" description="Tap the heart on any game to save it." action={<Button as={Link} to="/games">Browse games</Button>} />
        )}
      </section>

      <section aria-label="Favorite love notes">
        <h2 className="mb-3 flex items-center gap-2 text-xl"><Mail className="h-5 w-5 text-primary-600" aria-hidden /> Love notes</h2>
        {!isConnected ? (
          <p className="text-sm text-ink-soft">Love notes unlock once your partner has joined.</p>
        ) : notes.loading ? (
          <Skeleton className="h-24 w-full rounded-3xl" />
        ) : favNotes.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {favNotes.map((n) => (
              <li key={n.id}>
                <Card className="h-full bg-blush-50">
                  <p className="whitespace-pre-wrap break-words font-semibold">{n.body}</p>
                  <p className="mt-2 text-xs font-semibold text-ink-soft">{formatDate(n.created_at)}</p>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Star a love note in <Link to="/notes" className="font-bold text-primary-700 underline">Love Notes</Link> to keep it here.</p>
        )}
      </section>

      <section aria-label="Favorite memories">
        <h2 className="mb-3 flex items-center gap-2 text-xl"><ImageIcon className="h-5 w-5 text-primary-600" aria-hidden /> Memories</h2>
        {!isConnected ? (
          <p className="text-sm text-ink-soft">Memories unlock once your partner has joined.</p>
        ) : memories.loading ? (
          <Skeleton className="h-40 w-full rounded-3xl" />
        ) : favMemories.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {favMemories.map((m) => (
              <li key={m.id} className="overflow-hidden rounded-3xl bg-white shadow-soft">
                {m.url && <img src={m.url} alt={m.caption || 'Favorite memory'} className="aspect-square w-full object-cover" loading="lazy" />}
                <p className="truncate p-2 text-xs font-bold">{m.caption || formatDate(m.memory_date)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Heart a photo in <Link to="/memories" className="font-bold text-primary-700 underline">Our Memories</Link> to keep it here.</p>
        )}
      </section>
    </div>
  )
}
