import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/utils/cn'

/**
 * Menu dropdown. `trigger` receives ({ open, props }) to render the button.
 * items: [{ label, icon, onSelect, danger, to, href, divider }]
 */
export default function Dropdown({ trigger, items, align = 'right', className }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        root.current?.querySelector('[aria-haspopup]')?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const els = [...root.current.querySelectorAll('[role="menuitem"]')]
        const i = els.indexOf(document.activeElement)
        els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className={cn('relative', className)}>
      {trigger({ open, props: { 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': menuId, onClick: () => setOpen((o) => !o) } })}
      {open && (
        <div
          id={menuId}
          role="menu"
          className={cn('absolute z-50 mt-2 min-w-56 overflow-hidden rounded-2xl border border-primary-100 bg-white p-1.5 shadow-card', align === 'right' ? 'right-0' : 'left-0')}
        >
          {items.map((item, i) =>
            item.divider ? (
              <hr key={i} className="my-1 border-primary-100" />
            ) : (
              <button
                key={i}
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  item.onSelect?.()
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-primary-50 focus:bg-primary-50 focus:outline-none',
                  item.danger ? 'text-danger-deep hover:bg-danger-soft' : 'text-ink',
                )}
              >
                {item.icon && <item.icon className="h-4 w-4 text-ink-soft" aria-hidden />}
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
