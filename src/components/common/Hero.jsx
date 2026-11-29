import { cn } from '@/utils/cn'

const TONES = {
  brand: 'bg-brand-gradient',
  love: 'bg-love-gradient',
  night: 'bg-gradient-to-br from-primary-900 via-primary-700 to-blush-600',
}

/** Gradient page header shared by the main pages: eyebrow, title, subtitle, glass chips, actions and an optional visual on the right. */
export default function Hero({ eyebrow, title, subtitle, tone = 'brand', aside, actions, children, className, ...props }) {
  return (
    <section className={cn('relative overflow-hidden rounded-4xl p-6 text-white shadow-glow sm:p-8', TONES[tone], className)} {...props}>
      <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-blush-400/25" aria-hidden />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0 max-w-xl">
          {eyebrow && <p className="text-sm font-bold text-white/80">{eyebrow}</p>}
          <h1 className="text-3xl sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1 text-white/85">{subtitle}</p>}
          {children && <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>}
          {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {aside}
      </div>
    </section>
  )
}

/** Frosted chip for stats inside a Hero. */
export function HeroChip({ icon: Icon, children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur', className)}>
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </span>
  )
}
