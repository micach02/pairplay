import { Loader2 } from 'lucide-react'
import { cn } from '@/utils/cn'

const VARIANTS = {
  primary: 'bg-primary-600 text-white shadow-soft hover:bg-primary-700 active:bg-primary-800 disabled:hover:bg-primary-600',
  love: 'bg-love-gradient text-white shadow-glow hover:brightness-105 active:brightness-95',
  secondary: 'bg-white text-primary-700 border border-primary-200 hover:bg-primary-50 hover:border-primary-300',
  // For buttons sitting on a purple/pink gradient: solid white that stays readable on hover and press.
  white: 'bg-white text-primary-700 shadow-card hover:bg-primary-50 active:bg-primary-100',
  soft: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  ghost: 'text-ink hover:bg-primary-50',
  danger: 'bg-danger text-white hover:bg-danger-deep',
  dangerSoft: 'bg-danger-soft text-danger-deep hover:bg-red-200',
}
const SIZES = {
  sm: 'min-h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'min-h-11 px-5 text-[0.95rem] gap-2 rounded-2xl',
  lg: 'min-h-14 px-7 text-base gap-2.5 rounded-2xl',
}

/** `as` lets you render a router <Link> (or <a>) with button styling. */
export default function Button({
  as: Tag = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  iconRight: IconRight,
  full = false,
  className,
  children,
  disabled,
  type,
  ...props
}) {
  const isButton = Tag === 'button'
  return (
    <Tag
      type={isButton ? type || 'button' : undefined}
      disabled={isButton ? disabled || loading : undefined}
      aria-disabled={!isButton && (disabled || loading) ? true : undefined}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-bold transition-all duration-150 active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        full && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon ? <Icon className="h-[1.1em] w-[1.1em]" aria-hidden /> : null}
      {children}
      {IconRight && !loading ? <IconRight className="h-[1.1em] w-[1.1em]" aria-hidden /> : null}
    </Tag>
  )
}

export function IconButton({ label, icon: Icon, className, size = 'md', variant = 'ghost', ...props }) {
  const dims = size === 'sm' ? 'h-9 w-9' : 'h-11 w-11'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-2xl transition-colors disabled:opacity-50',
        variant === 'ghost' ? 'text-ink hover:bg-primary-50' : 'bg-white text-primary-700 shadow-soft hover:bg-primary-50',
        dims,
        className,
      )}
      {...props}
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  )
}
