import { cn } from '@/utils/cn'

/**
 * Keeps a screen's primary action (Lock in / Next) reachable on small screens.
 * It sticks just above the fixed reaction bar; the room page exposes that bar's
 * height through the --room-bar CSS variable.
 */
export default function StickyAction({ children, className }) {
  return (
    <div
      className={cn('sticky z-20 -mx-4 bg-gradient-to-t from-canvas via-canvas/95 to-transparent px-4 pb-2 pt-5', className)}
      style={{ bottom: 'var(--room-bar, 0.5rem)' }}
    >
      {children}
    </div>
  )
}
