import { CalendarHeart, Gamepad2, Heart, Home, Image, Mail, MessageCircleQuestion, Target } from 'lucide-react'

export const MAIN_NAV = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/daily', label: 'Daily Question', short: 'Daily', icon: MessageCircleQuestion },
  { to: '/challenges', label: 'Challenges', icon: Target },
  { to: '/notes', label: 'Love Notes', short: 'Notes', icon: Mail },
  { to: '/memories', label: 'Our Memories', short: 'Memories', icon: Image },
  { to: '/calendar', label: 'Calendar', icon: CalendarHeart },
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
