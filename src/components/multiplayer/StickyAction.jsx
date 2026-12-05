import { cn } from '@/utils/cn'

/**
 * Keeps a screen's primary action (Lock in / Next) reachable on small screens.
 * When `active`, it sticks just above the fixed reaction bar (the room page exposes that bar's height through the
 * --room-bar CSS variable). While there is nothing to confirm yet (`active={false}`) it stays in the page flow, so it
 * never floats over the question you are still reading.
 */
export default function StickyAction({ children, className, active = true }) {
  return (
    <div
      className={cn('z-20 -mx-4 px-4 pb-2', active ? 'sticky border-t border-primary-100/70 bg-canvas/95 pt-2 backdrop-blur' : 'pt-1', className)}
      style={active ? { bottom: 'var(--room-bar, 0.5rem)' } : undefined}
    >
      {children}
    </div>
  )
}
