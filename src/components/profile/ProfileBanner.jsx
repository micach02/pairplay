import Avatar from '@/components/common/Avatar'
import { coverCss } from '@/data/profile'
import { timeAgo } from '@/utils/dates'
import { cn } from '@/utils/cn'

/** A person's current mood as a small speech bubble: "😴 Sleepy · 2 hours ago". */
export function MoodBubble({ status, className }) {
  if (!status) return null
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-sm font-bold text-primary-800', className)} title="Mood">
      <span aria-hidden>{status.emoji}</span>
      <span className="truncate">{status.text || 'Feeling something'}</span>
      {status.at && <span className="shrink-0 text-xs font-semibold text-ink-soft">· {timeAgo(status.at)}</span>}
    </span>
  )
}

/**
 * The identity header shared by every profile page: a themed cover, the avatar, the name, an optional mood
 * and a row of chips. `photo` renders over the avatar (e.g. the camera button), `actions` sit beside the name.
 */
export default function ProfileBanner({ name, avatarUrl, cover, online, eyebrow, eyebrowClass = 'text-primary-600', subtitle, status, photo, actions, chips, label }) {
  return (
    <section className="overflow-hidden rounded-4xl bg-white shadow-soft" aria-label={label ?? `${name}'s profile`}>
      <div className="relative h-32 overflow-hidden sm:h-40" style={{ backgroundImage: coverCss(cover) }}>
        <div className="pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-white/15" aria-hidden />
        <div className="pointer-events-none absolute -bottom-16 left-1/4 h-40 w-40 rounded-full bg-white/10" aria-hidden />
        <div className="pointer-events-none absolute bottom-3 left-6 h-3 w-3 rounded-full bg-white/40" aria-hidden />
      </div>
      <div className="px-5 pb-5 sm:px-7">
        {/* the avatar straddles the cover edge; everything else sits fully below it */}
        <div className="-mt-14 flex items-end justify-between gap-3">
          <div className="relative shrink-0">
            <span className="block rounded-full bg-white p-1.5 shadow-card">
              <Avatar name={name} src={avatarUrl} size="xl" online={online} />
            </span>
            {photo}
          </div>
          {actions && <div className="flex flex-wrap justify-end gap-2 pb-1">{actions}</div>}
        </div>
        <div className="mt-3 min-w-0">
          {eyebrow && <p className={cn('text-xs font-extrabold uppercase tracking-widest', eyebrowClass)}>{eyebrow}</p>}
          <h1 className="truncate text-3xl sm:text-4xl">{name}</h1>
          {subtitle && <p className="mt-0.5 text-sm font-semibold text-ink-soft">{subtitle}</p>}
          {status && <MoodBubble status={status} className="mt-2" />}
        </div>
      </div>
      {chips && <ul className="flex flex-wrap gap-2 border-t border-primary-100 px-5 py-4 text-xs font-bold text-ink-soft sm:px-7">{chips}</ul>}
    </section>
  )
}

export function Chip({ icon: Icon, tone = 'plain', children, className }) {
  const tones = { plain: 'bg-canvas', blush: 'bg-blush-50 text-blush-700', primary: 'bg-primary-50 text-primary-700', warm: 'bg-warning-soft text-warning-deep' }
  return (
    <li className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5', tones[tone], className)}>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {children}
    </li>
  )
}
