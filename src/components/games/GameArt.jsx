import { cn } from '@/utils/cn'

/**
 * Game thumbnail. Uses `thumbnail_url` when an admin has set one, otherwise renders
 * generated art from the game's `theme` ({ emoji, from, to }), so no image assets are needed.
 */
export default function GameArt({ game, className, emojiClass = 'text-6xl' }) {
  const theme = game?.theme || {}
  if (game?.thumbnail_url) {
    return <img src={game.thumbnail_url} alt="" loading="lazy" decoding="async" className={cn('h-full w-full object-cover', className)} />
  }
  return (
    <div
      className={cn('relative flex h-full w-full items-center justify-center overflow-hidden', className)}
      style={{ background: `linear-gradient(135deg, ${theme.from || '#8B5CF6'}, ${theme.to || '#F472B6'})` }}
      aria-hidden
    >
      <span className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/15" />
      <span className="absolute -bottom-8 -left-6 h-32 w-32 rounded-full bg-white/10" />
      <span className="absolute left-1/4 top-4 h-3 w-3 rounded-full bg-white/40" />
      <span className="absolute bottom-6 right-1/4 h-2 w-2 rounded-full bg-white/50" />
      <span className={cn('relative drop-shadow-lg', emojiClass)}>{theme.emoji || '💜'}</span>
    </div>
  )
}
