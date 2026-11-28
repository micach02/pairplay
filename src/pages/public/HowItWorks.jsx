import { Link } from 'react-router-dom'
import { Link2, Play, Sparkles, UserPlus } from 'lucide-react'
import Button from '@/components/common/Button'
import { useDocumentTitle } from '@/hooks/useMisc'

const STEPS = [
  { icon: UserPlus, title: 'Create your accounts', text: 'Each of you signs up with an email (or Google). No second account is needed for Together mode.' },
  { icon: Link2, title: 'Pair up privately', text: 'Create a couple space and share the invitation link or 8-character code. It expires after 48 hours, works once, and you both confirm.' },
  { icon: Play, title: 'Pick a game & a mode', text: 'Choose a game, then Long-distance (two devices) or Together (one device). In long-distance mode you get a room link to share.' },
  { icon: Sparkles, title: 'Answer, reveal, laugh', text: 'Both of you answer in secret. When you have both locked in, answers are revealed at the same time, with scores calculated by the server.' },
]

const FAQ = [
  ['What if my partner disconnects?', 'The game state lives on the server, not in a browser tab. If someone drops, they simply reopen the room link and pick up exactly where they left off.'],
  ['Can we skip questions we don’t want to answer?', 'Always. Skipping is free, never penalised, and the skipped answers are never shown.'],
  ['Who can see our answers, notes and photos?', 'Only the two of you. Everything is protected with row-level security in the database, not just hidden in the interface.'],
  ['Do we both need to be online at the same time?', 'For live games, yes. For daily questions, challenges, love notes and memories, you can each take your own time.'],
]

export default function HowItWorks() {
  useDocumentTitle('How it works')
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="text-center text-4xl">How PairPlay works</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-ink-soft">From sign-up to your first laugh in about two minutes.</p>

      <ol className="mt-12 space-y-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-3xl border border-primary-100 bg-white p-5 shadow-soft sm:p-6">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-love-gradient text-white shadow-glow">
              <s.icon className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-primary-600">Step {i + 1}</p>
              <h2 className="text-xl">{s.title}</h2>
              <p className="mt-1 text-ink-soft">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <h2 className="mt-16 text-center text-3xl">Good to know</h2>
      <dl className="mt-8 space-y-3">
        {FAQ.map(([q, a]) => (
          <div key={q} className="rounded-3xl bg-white p-5 shadow-soft">
            <dt className="font-extrabold">{q}</dt>
            <dd className="mt-1 text-ink-soft">{a}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-12 text-center">
        <Button as={Link} to="/register" size="lg" variant="love">
          Get started free
        </Button>
      </div>
    </div>
  )
}
