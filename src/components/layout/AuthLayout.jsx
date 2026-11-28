import { Link, Outlet } from 'react-router-dom'
import Logo from '@/components/common/Logo'

export default function AuthLayout() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-primary-300/40 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-blush-300/40 blur-3xl" aria-hidden />
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo tagline />
        </div>
        <div className="rounded-4xl border border-primary-100 bg-white p-6 shadow-card sm:p-8">
          <Outlet />
        </div>
        <p className="mt-6 text-center text-xs text-ink-soft">
          By continuing you agree to our{' '}
          <Link to="/terms" className="font-bold text-primary-700 underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="font-bold text-primary-700 underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
