import { NavLink } from 'react-router-dom'
import Avatar from '@/components/common/Avatar'
import { shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/utils/cn'

/** "You | Your partner" switcher shared by both profile pages. Only shown once a partner has joined. */
export default function ProfileTabs() {
  const { profile } = useAuth()
  const { partner, partnerOnline, isConnected } = useCouple()
  if (!isConnected || !partner) return null
  const items = [
    { to: '/profile', end: true, name: 'My profile', who: profile, online: true },
    { to: '/profile/partner', end: false, name: `${shownName(partner)}'s profile`, who: partner, online: partnerOnline },
  ]
  return (
    <nav aria-label="Profiles" className="grid grid-cols-2 gap-1.5 rounded-3xl bg-primary-50 p-1.5">
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.end}
          className={({ isActive }) =>
            cn(
              'flex min-w-0 items-center justify-center gap-2 rounded-2xl px-3 py-2 text-sm font-extrabold transition-colors',
              isActive ? 'bg-white text-primary-700 shadow-soft' : 'text-ink-soft hover:bg-white/60',
            )
          }
        >
          <Avatar name={shownName(i.who)} src={i.who?.avatar_url} size="xs" online={i.online} />
          <span className="truncate">{i.name}</span>
        </NavLink>
      ))}
    </nav>
  )
}
