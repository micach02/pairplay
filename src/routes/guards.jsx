import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { CoupleProvider } from '@/contexts/CoupleContext'
import { NotificationsProvider } from '@/contexts/NotificationsContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { PageLoader } from '@/components/common/Display'
import VerifyEmail from '@/pages/auth/VerifyEmail'
import NotFound from '@/pages/public/NotFound'

/** Everything behind this guard needs a signed-in, email-verified user. */
export function RequireAuth() {
  const { session, loading, emailVerified } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Getting things ready…" />
  if (!session) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (!emailVerified) return <VerifyEmail />
  return (
    <CoupleProvider>
      <NotificationsProvider>
        <SettingsProvider>
          <Outlet />
        </SettingsProvider>
      </NotificationsProvider>
    </CoupleProvider>
  )
}

/** Login / register: signed-in users are sent on to the app. */
export function GuestOnly() {
  const { session, loading } = useAuth()
  const params = new URLSearchParams(useLocation().search)
  if (loading) return <PageLoader />
  if (session) {
    const next = params.get('next')
    return <Navigate to={next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'} replace />
  }
  return <Outlet />
}

/** Admin area. Non-admins get a plain 404 so the area's existence isn't advertised. */
export function RequireAdmin() {
  const { profile, loading } = useAuth()
  if (loading || !profile) return <PageLoader />
  if (profile.role !== 'admin') return <NotFound inApp />
  return <Outlet />
}
