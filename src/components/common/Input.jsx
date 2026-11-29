import { useId, useState } from 'react'
import { ChevronDown, Eye, EyeOff } from 'lucide-react'
import { cn } from '@/utils/cn'

const base =
  'w-full rounded-2xl border bg-white px-4 text-[0.95rem] text-ink placeholder:text-ink-soft/70 transition-shadow ' +
  'focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:bg-primary-50/50 disabled:text-ink-soft'

/** Label + control + hint/error wrapper that wires up aria attributes. */
export function Field({ label, hint, error, id, children, className, required }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-bold text-ink">
          {label}
          {required && (
            <span className="text-blush-600" aria-hidden>
              {' '}
              *
            </span>
          )}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="text-xs font-semibold text-danger-deep">
          {error}
        </p>
      )}
    </div>
  )
}

function describedBy(id, hint, error) {
  return error ? `${id}-err` : hint ? `${id}-hint` : undefined
}

export default function Input({ label, hint, error, icon: Icon, className, wrapperClassName, ref, required, type, ...props }) {
  const auto = useId()
  const id = props.id || auto
  const [reveal, setReveal] = useState(false)
  const isPassword = type === 'password'
  return (
    <Field label={label} hint={hint} error={error} id={id} className={wrapperClassName} required={required}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />}
        <input
          id={id}
          ref={ref}
          required={required}
          type={isPassword && reveal ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={cn(base, 'min-h-12', Icon && 'pl-11', isPassword && 'pr-12', error ? 'border-danger/60' : 'border-primary-100', className)}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? 'Hide password' : 'Show password'}
            aria-pressed={reveal}
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-ink-soft hover:bg-primary-50"
          >
            {reveal ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        )}
      </div>
    </Field>
  )
}

export function Textarea({ label, hint, error, className, wrapperClassName, ref, required, maxLength, value, rows = 4, ...props }) {
  const auto = useId()
  const id = props.id || auto
  return (
    <Field label={label} hint={hint} error={error} id={id} className={wrapperClassName} required={required}>
      <textarea
        id={id}
        ref={ref}
        rows={rows}
        value={value}
        maxLength={maxLength}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(base, 'resize-y py-3 leading-relaxed', error ? 'border-danger/60' : 'border-primary-100', className)}
        {...props}
      />
      {maxLength && typeof value === 'string' && (
        <p className="text-right text-xs text-ink-soft" aria-hidden>
          {value.length}/{maxLength}
        </p>
      )}
    </Field>
  )
}

/** Styled native <select>: accessible and keyboard friendly on every device. */
export function Select({ label, hint, error, options = [], className, wrapperClassName, ref, children, ...props }) {
  const auto = useId()
  const id = props.id || auto
  return (
    <Field label={label} hint={hint} error={error} id={id} className={wrapperClassName}>
      <div className="relative">
        <select
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          className={cn(base, 'min-h-12 appearance-none pr-10', error ? 'border-danger/60' : 'border-primary-100', className)}
          {...props}
        >
          {children ??
            options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
      </div>
    </Field>
  )
}

/** Accessible on/off switch */
export function Toggle({ checked, onChange, label, description, disabled }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer font-bold text-ink">
          {label}
        </label>
        {description && <p className="text-sm text-ink-soft">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-primary-600' : 'bg-primary-200',
        )}
      >
        <span className={cn('absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  )
}
