import { Link, Outlet } from 'react-router-dom'
import Logo from '@/components/common/Logo'

const PERKS = [
  ['🎮', 'Games made for two', 'Trivia, would-you-rathers, truth or dare and more, live across two devices or on one phone.'],
  ['🌴', 'Bisaya & Pinoy fun', 'Fiesta, videoke and island-trip games with a Visayan vibe, in plain English.'],
  ['🔒', 'Private to the two of you', 'Your answers, notes and photos are visible only to you and your partner.'],
]

export default function AuthLayout() {
  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:flex-col lg:justify-between" aria-hidden="false">
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/10" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-blush-400/30" aria-hidden />
        <Logo light tagline />
        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight">Two hearts,<br />one playground. 💜</h2>
          <ul className="mt-8 space-y-5">
            {PERKS.map(([emoji, title, text]) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl" aria-hidden>{emoji}</span>
                <div>
                  <p className="font-extrabold">{title}</p>
                  <p className="text-sm text-white/85">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/75">Free to play · Works in any browser · No app to install</p>
      </aside>

      {/* Form */}
      <div className="relative flex flex-col items-center justify-center overflow-hidden px-4 py-10">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-primary-300/30 blur-3xl lg:hidden" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-blush-300/30 blur-3xl" aria-hidden />
        <div className="relative w-full max-w-md">
          <div className="mb-6 flex justify-center lg:hidden">
            <Logo tagline />
          </div>
          <div className="rounded-4xl border border-primary-100 bg-white p-6 shadow-card sm:p-8">
            <Outlet />
          </div>
          <p className="mt-6 text-center text-xs text-ink-soft">
            By continuing you agree to our{' '}
            <Link to="/terms" className="font-bold text-primary-700 underline">Terms</Link> and{' '}
            <Link to="/privacy" className="font-bold text-primary-700 underline">Privacy Policy</Link>.
          </p>
          <p className="mt-2 text-center text-xs"><Link to="/" className="font-bold text-ink-soft hover:text-primary-700">← Back to home</Link></p>
        </div>
      </div>
    </div>
  )
}
