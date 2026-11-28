import { Link } from 'react-router-dom'
import { cn } from '@/utils/cn'

export function LogoMark({ className }) {
  return (
    <span className={cn('inline-flex h-9 w-9 items-center justify-center rounded-xl bg-love-gradient shadow-glow', className)} aria-hidden>
      <svg viewBox="0 0 64 64" className="h-6 w-6">
        <path d="M32 50 C14 38 12 26 20 21 C25 18 30 21 32 25 C34 21 39 18 44 21 C52 26 50 38 32 50 Z" fill="#fff" />
      </svg>
    </span>
  )
}

export default function Logo({ to = '/', className, light = false, tagline = false }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 rounded-xl', className)} aria-label="PairPlay home">
      <LogoMark />
      <span className="leading-none">
        <span className={cn('block text-xl font-extrabold tracking-tight', light ? 'text-white' : 'text-ink')}>
          Pair<span className={light ? 'text-blush-200' : 'text-gradient'}>Play</span>
        </span>
        {tagline && <span className={cn('mt-1 block text-[0.7rem] font-semibold', light ? 'text-white/80' : 'text-ink-soft')}>Two hearts, one playground</span>}
      </span>
    </Link>
  )
}
