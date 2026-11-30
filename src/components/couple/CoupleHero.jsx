import { CalendarHeart, Pencil, Quote } from 'lucide-react'
import { AvatarPair } from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { coverCss } from '@/data/profile'
import { shownName } from '@/contexts/AuthContext'
import { formatDate } from '@/utils/dates'
import { formatBreakdown, togetherBreakdown } from '@/utils/journey'

/** The couple's banner: their chosen cover colors, both avatars, the name, a motto and how long they have been together. */
export default function CoupleHero({ couple, me, partner, partnerOnline, onEdit }) {
  const b = togetherBreakdown(couple.anniversary)
  return (
    <section className="relative overflow-hidden rounded-4xl p-6 text-white shadow-glow sm:p-8" style={{ backgroundImage: coverCss(couple.cover) }} aria-label="Your couple space">
      <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-white/10" aria-hidden />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0 max-w-xl">
          <p className="text-sm font-bold text-white/85">Your couple space</p>
          <h1 className="break-words text-3xl sm:text-4xl">{couple.name}</h1>
          <p className="mt-1 text-white/90">
            {partnerOnline ? `${shownName(partner)} is online 🟢` : `${shownName(partner)} is offline right now`}
          </p>
          {couple.motto?.trim() && (
            <p className="mt-3 flex items-start gap-2 text-base font-semibold italic text-white/95">
              <Quote className="mt-0.5 h-4 w-4 shrink-0 opacity-80" aria-hidden />
              <span className="break-words">{couple.motto}</span>
            </p>
          )}
          {b && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-extrabold backdrop-blur">
                <CalendarHeart className="h-4 w-4" aria-hidden /> {formatBreakdown(b)}
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur">{b.totalDays.toLocaleString()} days together · since {formatDate(couple.anniversary)}</span>
            </div>
          )}
          <div className="mt-5">
            <Button variant="white" size="sm" icon={Pencil} onClick={onEdit}>Edit our space</Button>
          </div>
        </div>
        <AvatarPair
          size="lg"
          a={{ name: shownName(me), src: me?.avatar_url, online: true }}
          b={{ name: shownName(partner), src: partner?.avatar_url, online: partnerOnline }}
        />
      </div>
    </section>
  )
}
