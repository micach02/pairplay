import { Link } from 'react-router-dom'
import { DatabaseZap } from 'lucide-react'
import Button from '@/components/common/Button'
import Logo from '@/components/common/Logo'

/** Honest placeholder shown when no Supabase credentials are configured. */
export default function SetupRequired() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
      <Logo className="mb-6" />
      <div className="w-full max-w-xl rounded-4xl border border-primary-100 bg-white p-6 shadow-card sm:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-soft text-warning-deep">
          <DatabaseZap className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl">Backend not connected yet</h1>
        <p className="mt-2 text-ink-soft">
          PairPlay needs a Supabase project for accounts, games and real-time play. No credentials were found, so the app is not pretending to work.
        </p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-ink">
          <li>Create a free project at supabase.com.</li>
          <li>
            Run the SQL files in <code className="rounded bg-primary-50 px-1.5 py-0.5">supabase/migrations</code> (in order), then <code className="rounded bg-primary-50 px-1.5 py-0.5">supabase/seed.sql</code>.
          </li>
          <li>
            Copy <code className="rounded bg-primary-50 px-1.5 py-0.5">.env.example</code> to <code className="rounded bg-primary-50 px-1.5 py-0.5">.env</code> and set <code className="rounded bg-primary-50 px-1.5 py-0.5">VITE_SUPABASE_URL</code> and <code className="rounded bg-primary-50 px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code>.
          </li>
          <li>Restart the dev server (<code className="rounded bg-primary-50 px-1.5 py-0.5">npm run dev</code>).</li>
        </ol>
        <p className="mt-4 text-sm text-ink-soft">The README walks through authentication, Google sign-in, Realtime and storage setup.</p>
        <Button as={Link} to="/" variant="secondary" className="mt-6">
          Back to home
        </Button>
      </div>
    </div>
  )
}
