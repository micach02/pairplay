import { CalendarHeart, Gamepad2, Heart, Home, Image, Mail, MessageCircleQuestion, Target } from 'lucide-react'

// `key` / `shortKey` are translation keys (see data/strings.js).
export const MAIN_NAV = [
  { to: '/dashboard', key: 'nav.home', label: 'Home', icon: Home },
  { to: '/games', key: 'nav.games', label: 'Games', icon: Gamepad2 },
  { to: '/daily', key: 'nav.daily', shortKey: 'nav.daily.short', label: 'Daily Question', short: 'Daily', icon: MessageCircleQuestion },
  { to: '/challenges', key: 'nav.challenges', label: 'Challenges', icon: Target },
  { to: '/notes', key: 'nav.notes', shortKey: 'nav.notes.short', label: 'Love Notes', short: 'Notes', icon: Mail },
  { to: '/memories', key: 'nav.memories', shortKey: 'nav.memories.short', label: 'Our Memories', short: 'Memories', icon: Image },
  { to: '/calendar', key: 'nav.calendar', label: 'Calendar', icon: CalendarHeart },
  { to: '/favorites', key: 'nav.favorites', label: 'Favorites', icon: Heart },
]

/** Sidebar sections (desktop). */
export const NAV_GROUPS = [
  { label: 'Play', paths: ['/dashboard', '/games', '/daily', '/challenges'] },
  { label: 'Our space', paths: ['/notes', '/memories', '/calendar'] },
  { label: 'Yours', paths: ['/favorites'] },
]

/** Pinned in the mobile bottom bar around the raised Play button; the rest live under "More". */
export const BOTTOM_NAV = ['/dashboard', '/daily', '/notes']
