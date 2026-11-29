import { CalendarHeart, Gamepad2, Heart, Home, Image, Mail, MessageCircleQuestion, Target } from 'lucide-react'

/** `shared: true` = part of the couple space, which stays locked until the partner has accepted the invitation. */
export const MAIN_NAV = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/daily', label: 'Daily Question', short: 'Daily', icon: MessageCircleQuestion, shared: true },
  { to: '/challenges', label: 'Challenges', icon: Target, shared: true },
  { to: '/notes', label: 'Love Notes', short: 'Notes', icon: Mail, shared: true },
  { to: '/memories', label: 'Our Memories', short: 'Memories', icon: Image, shared: true },
  { to: '/calendar', label: 'Calendar', icon: CalendarHeart, shared: true },
  { to: '/favorites', label: 'Favorites', icon: Heart },
]

/** Sidebar sections (desktop). */
export const NAV_GROUPS = [
  { label: 'Play', paths: ['/dashboard', '/games', '/daily', '/challenges'] },
  { label: 'Our space', paths: ['/notes', '/memories', '/calendar'] },
  { label: 'Yours', paths: ['/favorites'] },
]

/** Pinned in the mobile bottom bar around the raised Play button; the rest live under "More". */
export const BOTTOM_NAV = ['/dashboard', '/daily', '/notes']
