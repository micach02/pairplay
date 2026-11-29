import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Gamepad2, Languages, LogOut, Menu, Settings, Shield, User, Users, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import Logo from '@/components/common/Logo'
import Avatar from '@/components/common/Avatar'
import Dropdown from '@/components/common/Dropdown'
import { Badge } from '@/components/common/Display'
import { MAIN_NAV, BOTTOM_NAV, NAV_GROUPS } from '@/data/nav'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple, statusLabel } from '@/contexts/CoupleContext'
import { useNotifications } from '@/contexts/NotificationsContext'
import { usePrefs } from '@/contexts/PrefsContext'
import { useToast } from '@/contexts/ToastContext'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

function SideLink({ to, icon: Icon, children }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[0.95rem] font-bold transition-colors',
          isActive ? 'bg-primary-600 text-white shadow-glow' : 'text-ink-soft hover:bg-primary-50 hover:text-primary-700',
        )
      }
    >
      <Icon className="h-5 w-5" aria-hidden />
      {children}
    </NavLink>
  )
}

function PartnerChip({ compact = false }) {
  const { status, partner, partnerOnline } = useCouple()
  const tone = status === 'connected' ? (partnerOnline ? 'green' : 'gray') : status === 'invitation_pending' ? 'amber' : 'purple'
  const label = statusLabel(status, partnerOnline)
  return (
    <Link to={status === 'connected' ? '/dashboard' : '/pair'} className="rounded-full focus-visible:outline-offset-4" aria-label={`Pairing status: ${label}`}>
      <Badge tone={tone} className={cn('whitespace-nowrap py-1.5', compact && 'max-w-[7.5rem] text-[0.7rem]')}>
        <span className={cn('h-2 w-2 rounded-full', tone === 'green' ? 'bg-success' : tone === 'gray' ? 'bg-gray-400' : tone === 'amber' ? 'bg-warning' : 'bg-primary-500')} aria-hidden />
        <span className={cn(compact && 'truncate')}>
          {status === 'connected' && partner ? (compact ? shownName(partner) : `${shownName(partner)} · ${partnerOnline ? 'online' : 'offline'}`) : label}
        </span>
      </Badge>
    </Link>
  )
}

/** One-tap switch between English and Bisaya-flavored labels. */
function LangToggle() {
  const { lang, setLang } = usePrefs()
  const ceb = lang === 'ceb'
  return (
    <button
      onClick={() => setLang(ceb ? 'en' : 'ceb')}
      aria-pressed={ceb}
      aria-label={ceb ? 'Switch labels to English' : 'Switch labels to Bisaya'}
      title={ceb ? 'Bisaya labels on' : 'Use Bisaya labels'}
      className={cn('inline-flex h-11 items-center gap-1.5 rounded-2xl px-3 text-sm font-extrabold transition-colors', ceb ? 'bg-warning-soft text-warning-deep' : 'text-ink-soft hover:bg-primary-50')}
    >
      <Languages className="h-4 w-4" aria-hidden />
      <span className="hidden sm:inline">{ceb ? 'Bisaya' : 'EN'}</span>
    </button>
  )
}

export default function AppLayout() {
  const { profile, isAdmin, signOut } = useAuth()
  const { unread } = useNotifications()
  const { t } = usePrefs()
  const toast = useToast()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)

  // NB: effects must not implicitly return a value (React 19 treats it as a cleanup function)
  useEffect(() => {
    setMoreOpen(false)
    window.scrollTo({ top: 0 })
  }, [pathname])

  const logout = async () => {
    try {
      await signOut()
      navigate('/')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const accountItems = [
    { label: 'Profile', icon: User, onSelect: () => navigate('/profile') },
    { label: 'Couple space', icon: Users, onSelect: () => navigate('/pair') },
    { label: t('nav.settings'), icon: Settings, onSelect: () => navigate('/settings') },
    ...(isAdmin ? [{ label: 'Admin panel', icon: Shield, onSelect: () => navigate('/admin') }] : []),
    { divider: true },
    { label: 'Sign out', icon: LogOut, danger: true, onSelect: logout },
  ]

  const byPath = Object.fromEntries(MAIN_NAV.map((n) => [n.to, n]))
  const bottom = BOTTOM_NAV.map((p) => byPath[p])
  const playActive = pathname.startsWith('/games') || pathname.startsWith('/room')

  const BottomLink = ({ item }) => (
    <NavLink to={item.to} className={({ isActive }) => cn('flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-bold', isActive ? 'text-primary-700' : 'text-ink-soft')}>
      {({ isActive }) => (
        <>
          <span className={cn('flex h-8 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-primary-100')}>
            <item.icon className="h-5 w-5" aria-hidden />
          </span>
          {t(item.shortKey || item.key)}
        </>
      )}
    </NavLink>
  )

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:font-bold">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-primary-100 bg-white/80 p-4 backdrop-blur md:flex lg:w-72" aria-label="Main navigation">
        <Logo to="/dashboard" className="mb-5 px-2 pt-2" tagline />
        <nav className="flex-1 space-y-5 overflow-y-auto pr-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3.5 text-[0.7rem] font-extrabold uppercase tracking-widest text-ink-soft/80">{group.label}</p>
              <div className="space-y-1">
                {group.paths.map((p) => (
                  <SideLink key={p} to={p} icon={byPath[p].icon}>{t(byPath[p].key)}</SideLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-4 space-y-1 border-t border-primary-100 pt-4">
          <SideLink to="/notifications" icon={Bell}>{t('nav.notifications')}</SideLink>
          <SideLink to="/settings" icon={Settings}>{t('nav.settings')}</SideLink>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="safe-top sticky top-0 z-30 border-b border-primary-100/70 bg-canvas/85 backdrop-blur-lg">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="md:hidden">
              <Logo to="/dashboard" />
            </div>
            <div className="hidden md:block">
              <PartnerChip />
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <div className="md:hidden">
                <PartnerChip compact />
              </div>
              <LangToggle />
              <Link
                to="/notifications"
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-2xl text-ink hover:bg-primary-50"
                aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
              >
                <Bell className="h-5 w-5" aria-hidden />
                {unread > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-blush-500 px-1 text-[0.65rem] font-extrabold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
              <Dropdown
                items={accountItems}
                trigger={({ props }) => (
                  <button {...props} className="rounded-full focus-visible:outline-offset-4" aria-label="Account menu">
                    <Avatar name={shownName(profile)} src={profile?.avatar_url} size="md" />
                  </button>
                )}
              />
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-6 sm:px-6 md:pb-12" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation: a raised Play button in the middle */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-primary-100 bg-white/95 backdrop-blur md:hidden" aria-label="Main navigation">
        <ul className="mx-auto grid max-w-md grid-cols-5 items-end">
          <li><BottomLink item={bottom[0]} /></li>
          <li><BottomLink item={bottom[1]} /></li>
          <li className="flex justify-center">
            <Link
              to="/games"
              aria-label={t('nav.games')}
              aria-current={playActive ? 'page' : undefined}
              className={cn('-mt-6 flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 border-white text-white shadow-glow transition-transform active:scale-95', playActive ? 'bg-primary-700' : 'bg-love-gradient')}
            >
              <Gamepad2 className="h-6 w-6" aria-hidden />
              <span className="text-[0.62rem] font-extrabold leading-none">{t('nav.play')}</span>
            </Link>
          </li>
          <li><BottomLink item={bottom[2]} /></li>
          <li>
            <button
              onClick={() => setMoreOpen(true)}
              className="flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-[0.7rem] font-bold text-ink-soft"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
            >
              <span className="flex h-8 w-12 items-center justify-center rounded-full">
                <Menu className="h-5 w-5" aria-hidden />
              </span>
              {t('nav.more')}
            </button>
          </li>
        </ul>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="More navigation">
            <motion.div className="absolute inset-0 bg-ink/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMoreOpen(false)} />
            <motion.div
              className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-4xl bg-white p-5 shadow-card"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-lg font-extrabold">Everything else</p>
                <button onClick={() => setMoreOpen(false)} aria-label="Close menu" className="rounded-xl p-2 hover:bg-primary-50">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ...MAIN_NAV.filter((n) => !BOTTOM_NAV.includes(n.to) && n.to !== '/games').map((n) => ({ to: n.to, label: t(n.shortKey || n.key), icon: n.icon })),
                  { to: '/notifications', label: t('nav.notifications'), icon: Bell },
                  { to: '/pair', label: 'Couple', icon: Users },
                  { to: '/profile', label: 'Profile', icon: User },
                  { to: '/settings', label: t('nav.settings'), icon: Settings },
                  ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: Shield }] : []),
                ].map((item) => (
                  <Link key={item.to} to={item.to} className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-canvas px-1 text-center text-xs font-bold text-ink hover:bg-primary-50">
                    <item.icon className="h-6 w-6 text-primary-600" aria-hidden />
                    {item.label}
                  </Link>
                ))}
              </div>
              <button onClick={logout} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-danger-deep hover:bg-danger-soft">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
