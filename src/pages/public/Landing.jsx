import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CalendarHeart, Gamepad2, Globe2, Image, Lock, Mail, MessageCircleQuestion, Smartphone, Zap } from 'lucide-react'
import Button from '@/components/common/Button'
import GameArt from '@/components/games/GameArt'
import { useDocumentTitle } from '@/hooks/useMisc'
import { useAuthOptional } from '@/contexts/AuthOptional'

// Marketing copy only: the real catalogue is database-driven (see the Games Library).
const SHOWCASE = [
  { title: 'Who Knows Who Better?', desc: 'Guess each other’s answers.', theme: { emoji: '🧠', from: '#8B5CF6', to: '#F472B6' } },
  { title: 'Would You Rather?', desc: 'Reveal together, see your match.', theme: { emoji: '🤔', from: '#F472B6', to: '#F59E0B' } },
  { title: 'Truth or Dare', desc: 'Skip anything, always free.', theme: { emoji: '🎭', from: '#6D28D9', to: '#F472B6' } },
  { title: 'Couple Trivia', desc: 'Race the clock together.', theme: { emoji: '🧩', from: '#22C55E', to: '#8B5CF6' } },
  { title: 'Bisaya Would You Rather', desc: 'Fiesta, videoke & island trips.', theme: { emoji: '🏝️', from: '#F59E0B', to: '#DC2626' } },
  { title: 'Pinoy & Visayas Trivia', desc: 'Islands, food & festivals.', theme: { emoji: '🌴', from: '#2563EB', to: '#F59E0B' } },
  { title: 'Deep Talk', desc: 'Questions that connect.', theme: { emoji: '🌊', from: '#6D28D9', to: '#8B5CF6' } },
  { title: 'Love Language Quiz', desc: 'Compare, then talk.', theme: { emoji: '🔮', from: '#F472B6', to: '#8B5CF6' } },
]

const FEATURES = [
  { icon: Zap, title: 'Real-time, in sync', text: 'Both of you see the same question at the same moment, answers stay hidden until you both lock them in.' },
  { icon: Lock, title: 'Private by design', text: 'Row-level security keeps your answers, notes and photos visible to just the two of you.' },
  { icon: MessageCircleQuestion, title: 'A daily question', text: 'One small prompt a day. Reveal each other’s answers together.' },
  { icon: Mail, title: 'Love notes', text: 'A tiny private inbox for the sweet things you want to say.' },
  { icon: Image, title: 'Shared memories', text: 'A private photo timeline with albums, captions and favorites.' },
  { icon: CalendarHeart, title: 'Dates that matter', text: 'Anniversaries, birthdays and gentle reminders in one calendar.' },
]

export default function Landing() {
  useDocumentTitle()
  const auth = useAuthOptional()
  const signedIn = Boolean(auth?.user)

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-primary-300/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -right-32 top-20 h-[26rem] w-[26rem] rounded-full bg-blush-300/40 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-2 md:pb-24 md:pt-20">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-bold text-primary-700 shadow-soft">
              <span aria-hidden>💜</span> Games for couples, near or far
            </p>
            <h1 className="text-4xl leading-[1.05] sm:text-6xl">
              Two hearts,
              <br />
              <span className="text-gradient">one playground.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-soft">
              Play, laugh and get to know each other all over again. Open PairPlay on two different devices, answer together in real time, or pass one phone across the couch.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button as={Link} to={signedIn ? '/dashboard' : '/register'} size="lg" variant="love">
                {signedIn ? 'Open PairPlay' : 'Start playing, free'}
              </Button>
              <Button as={Link} to="/how-it-works" size="lg" variant="secondary">
                See how it works
              </Button>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-ink-soft">
              <li>✓ Works in any browser</li>
              <li>✓ No app to install</li>
              <li>✓ Private to the two of you</li>
            </ul>
          </motion.div>

          {/* Illustration (decorative) */}
          <motion.div className="relative mx-auto w-full max-w-md" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }} aria-hidden>
            <div className="rounded-4xl border border-primary-100 bg-white p-5 shadow-card">
              <p className="text-center text-xs font-extrabold uppercase tracking-wider text-primary-600">Round 3 of 10</p>
              <p className="mt-3 text-center text-xl font-extrabold leading-snug">Would you rather have a candlelit dinner at home or a picnic under the stars?</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-3xl border-2 border-primary-500 bg-primary-50 p-4 text-center">
                  <div className="text-4xl">🕯️</div>
                  <div className="mt-1 text-sm font-bold">Candlelit dinner</div>
                </div>
                <div className="rounded-3xl border-2 border-primary-100 p-4 text-center">
                  <div className="text-4xl">🌌</div>
                  <div className="mt-1 text-sm font-bold">Starlit picnic</div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-sm font-bold">
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success" /> Partner answered</span>
                <span className="text-primary-700">Reveal 💞</span>
              </div>
            </div>
            <div className="absolute -left-6 top-10 hidden animate-float rounded-2xl bg-white px-3 py-2 text-2xl shadow-card sm:block">😍</div>
            <div className="absolute -right-4 bottom-16 hidden animate-float rounded-2xl bg-white px-3 py-2 text-2xl shadow-card sm:block" style={{ animationDelay: '1.5s' }}>🎉</div>
          </motion.div>
        </div>
      </section>

      {/* TWO MODES */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl">Play the way you live</h2>
          <p className="mt-3 text-ink-soft">One platform for both kinds of date night.</p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="rounded-4xl bg-brand-gradient p-8 text-white shadow-card">
            <Globe2 className="h-9 w-9" aria-hidden />
            <h3 className="mt-4 text-2xl">Long-distance mode</h3>
            <p className="mt-2 text-white/85">Separate accounts, separate devices, one shared room. Connect with a private code, invite with a link, and play live, with online status, turns and reactions.</p>
          </div>
          <div className="rounded-4xl bg-love-gradient p-8 text-white shadow-card">
            <Smartphone className="h-9 w-9" aria-hidden />
            <h3 className="mt-4 text-2xl">Together mode</h3>
            <p className="mt-2 text-white/90">Sitting side by side? Pass the phone back and forth. No second account needed: the game hides each answer until you both reveal.</p>
          </div>
        </div>
      </section>

      {/* GAMES */}
      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-3xl sm:text-4xl">A playground of games</h2>
              <p className="mt-2 text-ink-soft">From silly to soulful. Hundreds of questions, always skippable.</p>
            </div>
            <Gamepad2 className="hidden h-10 w-10 text-primary-300 sm:block" aria-hidden />
          </div>
          <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {SHOWCASE.map((g) => (
              <li key={g.title} className="overflow-hidden rounded-3xl border border-primary-100 bg-canvas shadow-soft">
                <div className="h-28">
                  <GameArt game={g} emojiClass="text-5xl" />
                </div>
                <div className="p-4">
                  <h3 className="text-base leading-tight">{g.title}</h3>
                  <p className="mt-1 text-sm text-ink-soft">{g.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* BISAYA & PINOY */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid items-center gap-8 md:grid-cols-2">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-warning-soft px-4 py-1.5 text-sm font-extrabold text-warning-deep">🌴 Bisaya & Pinoy</p>
            <h2 className="mt-3 text-3xl sm:text-4xl">Games with a Bisaya heart</h2>
            <p className="mt-3 text-lg text-ink-soft">
              Lechon or adobo? Harana or a love letter? Videoke night or fiesta dance? Games that play the way Visayan couples actually live: big families, pasalubong, island trips and kilig. All in plain English, with short tips for the local terms.
            </p>
            <ul className="mt-5 space-y-2 text-ink-soft">
              <li>🏝️ Would You Rather: Bisaya Edition · 🍚 This or That: Pinoy Edition · 🌴 Pinoy &amp; Visayas Trivia</li>
              <li>🎉 Fiesta Truth or Dare · 💭 Pamilya &amp; Pangarap · 📸 Our Story, Bisaya Style · 🧠 How Well Do You Know Me?</li>
            </ul>
          </div>
          <div className="rounded-4xl border border-primary-100 bg-white p-6 shadow-card" aria-hidden>
            <p className="text-center text-xs font-extrabold uppercase tracking-widest text-primary-600">Would You Rather: Bisaya Edition · Round 4</p>
            <p className="mt-3 text-center text-xl font-extrabold leading-snug">Would you rather have a candlelit dinner, or a kamayan feast on the beach?</p>
            <p className="mt-2 text-center text-sm font-semibold italic text-ink-soft">💡 Kamayan = eating with your hands, no utensils.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-3xl border-2 border-primary-100 p-4 text-center"><div className="text-4xl">🕯️</div><div className="mt-1 text-sm font-bold">Candlelit dinner</div></div>
              <div className="rounded-3xl border-2 border-primary-500 bg-primary-50 p-4 text-center"><div className="text-4xl">🤲</div><div className="mt-1 text-sm font-bold">Kamayan on the beach</div></div>
            </div>
          </div>
        </div>
      </section>

      {/* ADULTS ONLY */}
      <section className="px-4 pb-6 sm:px-6">
        <div className="mx-auto max-w-6xl rounded-4xl border border-rose-200 bg-rose-50 p-6 sm:p-8">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-3xl shadow-glow" aria-hidden>🔥</span>
            <div className="flex-1">
              <h2 className="text-2xl">Init &amp; Intimacy: for adult couples (18+)</h2>
              <p className="mt-1 text-ink-soft">Flirty games, plus an Intimacy tier that is openly about desire and sex: a yes/maybe/no desire menu, truth or dare, honest conversations. Hidden until you opt in, for adults only, and every single question can be skipped. Consent first, always.</p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl">More than games</h2>
          <p className="mt-3 text-ink-soft">A private little home for the two of you.</p>
        </div>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-3xl border border-primary-100 bg-white p-6 shadow-soft">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-gradient text-primary-700">
                <f.icon className="h-6 w-6" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg">{f.title}</h3>
              <p className="mt-1.5 text-sm text-ink-soft">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-4xl rounded-4xl bg-love-gradient px-6 py-14 text-center text-white shadow-glow">
          <h2 className="text-3xl sm:text-4xl">Ready for your first game night?</h2>
          <p className="mx-auto mt-3 max-w-md text-white/90">Create your couple space, send one link, and start playing in under two minutes.</p>
          <Button as={Link} to={signedIn ? '/dashboard' : '/register'} size="lg" variant="white" className="mt-8">
            {signedIn ? 'Open PairPlay' : 'Create your free account'}
          </Button>
        </div>
      </section>
    </>
  )
}
