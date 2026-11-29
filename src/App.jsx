import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { ToastProvider } from '@/contexts/ToastContext'
import { PrefsProvider } from '@/contexts/PrefsContext'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { AuthOptionalContext } from '@/contexts/AuthOptional'
import { isSupabaseConfigured } from '@/services/supabase/client'
import PublicLayout from '@/components/layout/PublicLayout'
import AppRoutes from '@/routes/AppRoutes'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { PageLoader } from '@/components/common/Display'
import { basePath } from '@/utils/env'

const Landing = lazy(() => import('@/pages/public/Landing'))
const About = lazy(() => import('@/pages/public/About'))
const HowItWorks = lazy(() => import('@/pages/public/HowItWorks'))
const Privacy = lazy(() => import('@/pages/public/Privacy'))
const Terms = lazy(() => import('@/pages/public/Terms'))
const SetupRequired = lazy(() => import('@/pages/public/SetupRequired'))

function AuthBridge({ children }) {
  const auth = useAuth()
  return <AuthOptionalContext.Provider value={auth}>{children}</AuthOptionalContext.Provider>
}

/**
 * Without Supabase credentials we never pretend to be connected: the public
 * marketing pages still render, everything else explains how to configure the backend.
 */
function UnconfiguredApp() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="about" element={<About />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
        </Route>
        <Route path="*" element={<SetupRequired />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
       <PrefsProvider>
        <ToastProvider>
          <BrowserRouter basename={basePath() || undefined}>
            {isSupabaseConfigured ? (
              <AuthProvider>
                <AuthBridge>
                  <AppRoutes />
                </AuthBridge>
              </AuthProvider>
            ) : (
              <UnconfiguredApp />
            )}
          </BrowserRouter>
        </ToastProvider>
       </PrefsProvider>
      </MotionConfig>
    </ErrorBoundary>
  )
}
