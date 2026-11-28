import { cn } from '@/utils/cn'

const PALETTE = [
  'from-primary-400 to-primary-600',
  'from-blush-300 to-blush-500',
  'from-amber-300 to-orange-400',
  'from-emerald-300 to-teal-500',
  'from-sky-300 to-indigo-400',
]
const SIZES = { xs: 'h-7 w-7 text-[0.65rem]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-xl', xl: 'h-24 w-24 text-3xl' }

const hash = (s = '') => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
const initials = (name = '?') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?'

/** Avatar with image fallback to coloured initials and an optional online dot. */
export default function Avatar({ name, src, size = 'md', online, ring = false, className }) {
  const grad = PALETTE[hash(name) % PALETTE.length]
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-extrabold text-white',
          grad,
          SIZES[size],
          ring && 'ring-4 ring-white',
        )}
        role="img"
        aria-label={name ? `${name}'s avatar` : 'Avatar'}
      >
        {src ? <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" /> : initials(name)}
      </span>
      {online !== undefined && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white',
            online ? 'bg-success animate-pulseRing' : 'bg-gray-300',
          )}
          title={online ? 'Online' : 'Offline'}
        >
          <span className="sr-only">{online ? 'online' : 'offline'}</span>
        </span>
      )}
    </span>
  )
}

/** Two overlapping avatars with a heart between: the couple signature. */
export function AvatarPair({ a, b, size = 'md', className }) {
  return (
    <div className={cn('flex items-center', className)}>
      <Avatar name={a?.name} src={a?.src} size={size} ring online={a?.online} />
      <span className="-mx-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs shadow-soft" aria-hidden>
        💞
      </span>
      {b ? <Avatar name={b?.name} src={b?.src} size={size} ring online={b?.online} /> : (
        <span className={cn('inline-flex items-center justify-center rounded-full border-2 border-dashed border-primary-300 bg-white text-primary-400', SIZES[size])} aria-label="Partner not connected yet">
          ?
        </span>
      )}
    </div>
  )
}
