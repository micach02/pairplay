import { Link } from 'react-router-dom'
import Button from '@/components/common/Button'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function About() {
  useDocumentTitle('About')
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="text-sm font-extrabold uppercase tracking-wider text-primary-600">About PairPlay</p>
      <h1 className="mt-2 text-4xl">Two hearts, one playground.</h1>
      <div className="mt-6 space-y-5 text-lg leading-relaxed text-ink-soft">
        <p>
          PairPlay exists for one reason: to help couples have fun and feel close, whether they share a sofa or sit in different time zones.
        </p>
        <p>
          Great relationships are built on small, playful moments: a silly debate about pizza, a surprisingly deep answer at midnight, a message that arrives at exactly the right time. PairPlay turns those moments into games, questions and little rituals you can do together.
        </p>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {[
          ['🔒', 'Private first', 'Your answers, notes and photos belong to the two of you, enforced in the database.'],
          ['💬', 'Skip anything', 'No pressure. Every question can be skipped with no penalty.'],
          ['🤝', 'Friendly competition', 'Scores are for fun. Nobody loses a streak for missing a day.'],
        ].map(([emoji, t, d]) => (
          <div key={t} className="rounded-3xl bg-white p-5 shadow-soft">
            <div className="text-3xl" aria-hidden>{emoji}</div>
            <h2 className="mt-2 text-lg">{t}</h2>
            <p className="mt-1 text-sm text-ink-soft">{d}</p>
          </div>
        ))}
      </div>

      <p className="mt-10 rounded-3xl bg-soft-gradient p-5 text-sm text-ink-soft">
        PairPlay is an entertainment product. It is not therapy, counselling, or a clinical assessment. The Love Language Quiz and Deep Talk prompts are conversation starters for fun and reflection.
      </p>

      <div className="mt-10">
        <Button as={Link} to="/register" variant="love" size="lg">
          Join PairPlay
        </Button>
      </div>
    </div>
  )
}
