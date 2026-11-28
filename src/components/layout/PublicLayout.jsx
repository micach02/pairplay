import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import Logo from '@/components/common/Logo'
import Button from '@/components/common/Button'
import { useAuthOptional } from '@/contexts/AuthOptional'
import { cn } from '@/utils/cn'

const LINKS = [
  { to: '/how-it-works', label: 'How it works' },
  { to: '/about', label: 'About' },
]

export default function PublicLayout() {
  const [open, setOpen] = useState(false)
  const auth = useAuthOptional()
  const signedIn = Boolean(auth?.user)

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:font-bold">
        Skip to content
      </a>
      <header className="safe-top sticky top-0 z-40 border-b border-primary-100/60 bg-canvas/85 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('rounded-xl px-4 py-2 text-sm font-bold hover:bg-primary-50', isActive ? 'text-primary-700' : 'text-ink-soft')}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {signedIn ? (
              <Button as={Link} to="/dashboard" size="sm">
                Open PairPlay
              </Button>
            ) : (
              <>
                <Button as={Link} to="/login" variant="ghost" size="sm">
                  Log in
                </Button>
                <Button as={Link} to="/register" size="sm" variant="love">
                  Get started free
                </Button>
              </>
            )}
          </div>
          <button className="rounded-xl p-2 hover:bg-primary-50 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'}>
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {open && (
          <nav id="mobile-menu" className="space-y-1 border-t border-primary-100 bg-white px-4 py-3 md:hidden" aria-label="Mobile">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 font-bold hover:bg-primary-50">
                {l.label}
              </Link>
            ))}
            <div className="flex gap-2 pt-2">
              {signedIn ? (
                <Button as={Link} to="/dashboard" full>
                  Open PairPlay
                </Button>
              ) : (
                <>
                  <Button as={Link} to="/login" variant="secondary" full>
                    Log in
                  </Button>
                  <Button as={Link} to="/register" variant="love" full>
                    Sign up
                  </Button>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="border-t border-primary-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <div className="text-center sm:text-left">
            <Logo tagline />
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-semibold text-ink-soft" aria-label="Footer">
            <Link to="/about" className="hover:text-primary-700">About</Link>
            <Link to="/how-it-works" className="hover:text-primary-700">How it works</Link>
            <Link to="/privacy" className="hover:text-primary-700">Privacy</Link>
            <Link to="/terms" className="hover:text-primary-700">Terms</Link>
          </nav>
          <p className="text-xs text-ink-soft">© {new Date().getFullYear()} PairPlay. Made with 💜 for couples.</p>
        </div>
      </footer>
    </div>
  )
}
