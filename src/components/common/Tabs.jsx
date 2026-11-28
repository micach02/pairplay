import { useId, useRef } from 'react'
import { cn } from '@/utils/cn'

/** WAI-ARIA tabs with arrow-key navigation. Controlled: value + onChange. */
export default function Tabs({ tabs, value, onChange, label = 'Sections', className, variant = 'pill' }) {
  const base = useId()
  const refs = useRef([])
  const onKeyDown = (e, i) => {
    let next = null
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = tabs.length - 1
    if (next !== null) {
      e.preventDefault()
      onChange(tabs[next].value)
      refs.current[next]?.focus()
    }
  }
  return (
    <div role="tablist" aria-label={label} className={cn('no-scrollbar flex gap-1.5 overflow-x-auto', variant === 'pill' && 'rounded-2xl bg-primary-50 p-1.5', className)}>
      {tabs.map((t, i) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            role="tab"
            id={`${base}-tab-${t.value}`}
            aria-selected={active}
            aria-controls={`${base}-panel-${t.value}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors',
              active ? 'bg-white text-primary-700 shadow-soft' : 'text-ink-soft hover:text-ink',
            )}
          >
            {t.icon && <t.icon className="h-4 w-4" aria-hidden />}
            {t.label}
            {t.count !== undefined && <span className="rounded-full bg-primary-100 px-1.5 text-xs text-primary-700">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Panel helper: <TabPanel id=... value=... active=...> */
export function TabPanel({ active, children, className }) {
  return active ? (
    <div role="tabpanel" className={className}>
      {children}
    </div>
  ) : null
}
