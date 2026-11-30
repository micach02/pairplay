import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Gamepad2, Heart, Mail, Image as ImageIcon } from 'lucide-react'
import GameCard from '@/components/games/GameCard'
import Button from '@/components/common/Button'
import { Card, CardSkeletons, Skeleton } from '@/components/common/Display'
import Hero, { HeroChip } from '@/components/common/Hero'
import Tabs from '@/components/common/Tabs'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { useFavorites } from '@/hooks/useFavorites'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { listGames } from '@/services/games/gameService'
import { fetchNotes } from '@/services/couples/activityService'
import { listMemories } from '@/services/storage/memoryService'
import { formatDate } from '@/utils/dates'

function SectionHead({ icon: Icon, title, count, to, linkLabel }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl">
        <Icon className="h-5 w-5 text-primary-600" aria-hidden /> {title}
        <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-extrabold text-primary-800">{count}</span>
      </h2>
      {to && <Link to={to} className="text-sm font-bold text-primary-700 hover:underline">{linkLabel}</Link>}
    </div>
  )
}

function Hint({ children }) {
  return <p className="rounded-2xl border border-dashed border-primary-200 bg-white/70 p-4 text-sm text-ink-soft">{children}</p>
}

/** Everything you've starred: games, love notes and memories. */
export default function Favorites() {
  useDocumentTitle('Favorites')
  const { user } = useAuth()
  const { couple, partner, isConnected } = useCouple()
  const favorites = useFavorites()
  const games = useAsync(listGames, [])
  const notes = useAsync(() => fetchNotes(couple.id), [couple?.id], { enabled: isConnected })
  const memories = useAsync(() => listMemories(couple.id), [couple?.id], { enabled: isConnected })
  const [tab, setTab] = useState('all')

  const favGames = (games.data || []).filter((g) => favorites.set.has(g.id))
  const favNotes = (notes.data || []).filter((n) => n.is_favorite)
  const favMemories = (memories.data || []).filter((m) => m.is_favorite)
  const total = favGames.length + favNotes.length + favMemories.length
  const show = (k) => tab === 'all' || tab === k

  return (
    <div className="space-y-6">
      <Hero title="Favorites" subtitle="Your treasured games, notes and memories in one place." tone="love">
        <HeroChip icon={Gamepad2}>{favGames.length} game{favGames.length === 1 ? '' : 's'}</HeroChip>
        <HeroChip icon={Mail}>{favNotes.length} note{favNotes.length === 1 ? '' : 's'}</HeroChip>
        <HeroChip icon={ImageIcon}>{favMemories.length} memor{favMemories.length === 1 ? 'y' : 'ies'}</HeroChip>
      </Hero>

      <Tabs
        value={tab}
        onChange={setTab}
        label="Favorite types"
        tabs={[
          { value: 'all', label: 'All', count: total },
          { value: 'games', label: 'Games', icon: Gamepad2, count: favGames.length },
          { value: 'notes', label: 'Notes', icon: Mail, count: favNotes.length },
          { value: 'memories', label: 'Memories', icon: ImageIcon, count: favMemories.length },
        ]}
      />

      {show('games') && (
        <section aria-label="Favorite games">
          <SectionHead icon={Gamepad2} title="Games" count={favGames.length} to="/games" linkLabel="Browse games" />
          {games.loading || favorites.loading ? (
            <CardSkeletons count={3} />
          ) : favGames.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {favGames.map((g) => (
                <GameCard key={g.id} game={g} favorite onToggleFavorite={favorites.toggle} />
              ))}
            </div>
          ) : (
            <Hint>
              Tap the heart on a game to keep it handy. <Link to="/games" className="font-bold text-primary-700 underline">Browse games</Link>
            </Hint>
          )}
        </section>
      )}

      {show('notes') && (
        <section aria-label="Favorite love notes">
          <SectionHead icon={Mail} title="Love notes" count={favNotes.length} to={isConnected ? '/notes' : undefined} linkLabel="Open notes" />
          {!isConnected ? (
            <Hint>Love notes unlock once your partner has joined.</Hint>
          ) : notes.loading ? (
            <Skeleton className="h-24 w-full rounded-3xl" />
          ) : favNotes.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {favNotes.map((n) => {
                const mine = n.sender_id === user.id
                return (
                  <li key={n.id}>
                    <Card className="relative h-full overflow-hidden bg-gradient-to-br from-blush-50 to-white">
                      <span className="pointer-events-none absolute -right-1 -top-5 select-none text-8xl font-extrabold leading-none text-blush-200/70" aria-hidden>”</span>
                      <p className="relative whitespace-pre-wrap break-words font-semibold leading-relaxed">{n.body?.trim() ? n.body : '📷 Photo note'}</p>
                      <p className="relative mt-3 text-xs font-bold text-blush-700">
                        {mine ? 'You' : shownName(partner) || 'Your partner'} · {formatDate(n.created_at)}
                      </p>
                    </Card>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Hint>
              Star a love note in <Link to="/notes" className="font-bold text-primary-700 underline">Love Notes</Link> to keep it here.
            </Hint>
          )}
        </section>
      )}

      {show('memories') && (
        <section aria-label="Favorite memories">
          <SectionHead icon={ImageIcon} title="Memories" count={favMemories.length} to={isConnected ? '/memories' : undefined} linkLabel="Open memories" />
          {!isConnected ? (
            <Hint>Memories unlock once your partner has joined.</Hint>
          ) : memories.loading ? (
            <Skeleton className="h-40 w-full rounded-3xl" />
          ) : favMemories.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {favMemories.map((m) => (
                <li key={m.id} className="group relative aspect-square overflow-hidden rounded-3xl bg-primary-50 shadow-soft">
                  <Link to="/memories" className="absolute inset-0 block" aria-label={`Open memories: ${m.caption || formatDate(m.memory_date)}`}>
                    {m.url && <img src={m.url} alt={m.caption || 'Favorite memory'} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-2.5 pt-8 text-xs font-bold text-white">
                      <span className="block truncate">{m.caption || formatDate(m.memory_date)}</span>
                    </span>
                  </Link>
                  <span className="pointer-events-none absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-blush-500 shadow-soft"><Heart className="h-4 w-4 fill-blush-500" aria-hidden /></span>
                </li>
              ))}
            </ul>
          ) : (
            <Hint>
              Heart a photo in <Link to="/memories" className="font-bold text-primary-700 underline">Our Memories</Link> to keep it here.
            </Hint>
          )}
        </section>
      )}

      {total === 0 && !games.loading && !favorites.loading && (
        <div className="text-center">
          <Button as={Link} to="/games" variant="love">Find games to love</Button>
        </div>
      )}
    </div>
  )
}
