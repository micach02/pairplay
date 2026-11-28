import { useId } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { cn } from '@/utils/cn'
import Button from '@/components/common/Button'

// ---- Card -------------------------------------------------------------
export function Card({ as: Tag = 'div', className, padded = true, interactive = false, ...props }) {
  return (
    <Tag
      className={cn(
        'rounded-3xl border border-primary-100/70 bg-white shadow-soft',
        padded && 'p-5 sm:p-6',
        interactive && 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card',
        className,
      )}
      {...props}
    />
  )
}

// ---- Badge ------------------------------------------------------------
const BADGE = {
  purple: 'bg-primary-100 text-primary-800',
  pink: 'bg-blush-100 text-blush-700',
  green: 'bg-success-soft text-success-deep',
  amber: 'bg-warning-soft text-warning-deep',
  red: 'bg-danger-soft text-danger-deep',
  gray: 'bg-gray-100 text-gray-700',
  white: 'bg-white/90 text-primary-800',
}
export function Badge({ tone = 'purple', icon: Icon, className, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', BADGE[tone], className)}>
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {children}
    </span>
  )
}

// ---- Progress ----------------------------------------------------------
export function ProgressBar({ value, max = 100, label, tone = 'purple', className }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-primary-100', className)}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-500', tone === 'pink' ? 'bg-blush-400' : tone === 'green' ? 'bg-success' : 'bg-love-gradient')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

// ---- Skeleton / spinner ---------------------------------------------------
export function Skeleton({ className }) {
  return <div className={cn('skeleton', className)} aria-hidden />
}

export function Spinner({ label = 'Loading', className }) {
  return (
    <div role="status" className={cn('inline-flex items-center gap-2 text-ink-soft', className)}>
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-ink-soft" role="status">
      <span className="h-9 w-9 animate-spin rounded-full border-4 border-primary-100 border-t-primary-600" aria-hidden />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  )
}

export function CardSkeletons({ count = 3, className }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', className)} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-56 w-full rounded-3xl" />
      ))}
    </div>
  )
}

// ---- Empty / error states ---------------------------------------------------
export function EmptyState({ icon: Icon, emoji, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center rounded-3xl border border-dashed border-primary-200 bg-white/60 px-6 py-12 text-center', className)}>
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-soft-gradient text-3xl">
        {emoji ? <span aria-hidden>{emoji}</span> : Icon ? <Icon className="h-8 w-8 text-primary-600" aria-hidden /> : null}
      </div>
      <h3 className="text-lg">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-soft">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, className }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center rounded-3xl border border-danger/20 bg-danger-soft/50 px-6 py-10 text-center', className)}>
      <AlertTriangle className="mb-3 h-9 w-9 text-danger-deep" aria-hidden />
      <h3 className="text-lg">{title}</h3>
      {message && <p className="mt-1 max-w-md text-sm text-ink-soft">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

// ---- Tooltip ---------------------------------------------------------------
export function Tooltip({ text, children, side = 'top' }) {
  const id = useId()
  return (
    <span className="group relative inline-flex" aria-describedby={id}>
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          'pointer-events-none absolute left-1/2 z-40 w-max max-w-[16rem] -translate-x-1/2 rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-card transition-opacity',
          'group-hover:opacity-100 group-focus-within:opacity-100',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
        )}
      >
        {text}
      </span>
    </span>
  )
}

// ---- Page header ------------------------------------------------------------
export function PageHeader({ title, subtitle, icon: Icon, actions, className }) {
  return (
    <header className={cn('mb-6 flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-gradient text-primary-700">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
        )}
        <div>
          <h1 className="text-2xl sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-ink-soft sm:text-base">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
