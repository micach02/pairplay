import { Link } from 'react-router-dom'
import { Clock, Flame, Globe2, Heart, Smartphone, Users } from 'lucide-react'
import GameArt from '@/components/games/GameArt'
import { Badge } from '@/components/common/Display'
import Button from '@/components/common/Button'
import { isBisaya, isNaughty } from '@/data/gameFilters'
import { cn } from '@/utils/cn'

const DIFF_TONE = { easy: 'green', medium: 'amber', spicy: 'pink' }

/** Thumbnail, title, description, category, players, duration, favourite + Play. */
export default function GameCard({ game, favorite = false, onToggleFavorite, compact = false, className }) {
  const href = `/games/${game.slug}`
  const players = game.min_players === game.max_players ? `${game.max_players} players` : `${game.min_players}–${game.max_players} players`
  const naughty = isNaughty(game)
  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-3xl border bg-white shadow-soft transition-all duration-200 hover:-translate-y-1 hover:shadow-card',
        naughty ? 'border-rose-200' : 'border-primary-100/70',
        className,
      )}
    >
      <Link to={href} className="block" tabIndex={-1} aria-hidden>
        <div className={cn('relative', compact ? 'h-28' : 'h-36')}>
          <GameArt game={game} emojiClass={compact ? 'text-5xl' : 'text-6xl'} />
          <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {game.is_featured && <Badge tone="white" className="shadow-soft">✨ Featured</Badge>}
            {naughty && <Badge tone="red" icon={Flame} className="bg-rose-600 text-white shadow-soft">18+</Badge>}
            {isBisaya(game) && !naughty && <Badge tone="white" className="shadow-soft">🌴 Bisaya</Badge>}
          </div>
        </div>
      </Link>
      {onToggleFavorite && (
        <button
          onClick={() => onToggleFavorite(game.id)}
          aria-pressed={favorite}
          aria-label={favorite ? `Remove ${game.title} from favorites` : `Add ${game.title} to favorites`}
          className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-blush-500 shadow-soft backdrop-blur transition-transform hover:scale-110"
        >
          <Heart className={cn('h-5 w-5', favorite && 'fill-blush-500')} aria-hidden />
        </button>
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {game.category && <Badge tone="purple">{game.category.icon} {game.category.name}</Badge>}
          {!compact && <Badge tone={DIFF_TONE[game.difficulty]}>{game.difficulty}</Badge>}
        </div>
        <h3 className="text-lg leading-snug">
          <Link to={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {game.title}
          </Link>
        </h3>
        <p className={cn('mt-1 text-sm text-ink-soft', compact ? 'line-clamp-2' : 'line-clamp-3')}>{game.description}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap text-xs font-bold text-ink-soft">
            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />{compact ? game.max_players : players}</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden />~{game.duration_minutes}m</span>
            {game.supported_modes?.includes('ldr') && <Globe2 className="h-3.5 w-3.5 text-primary-500" aria-label="Long-distance" role="img" />}
            {game.supported_modes?.includes('together') && <Smartphone className="h-3.5 w-3.5 text-primary-500" aria-label="Together on one device" role="img" />}
          </div>
          <Button as="span" size="sm" variant={naughty ? 'love' : 'primary'} className="relative z-10 pointer-events-none">
            Play
          </Button>
        </div>
      </div>
    </article>
  )
}
