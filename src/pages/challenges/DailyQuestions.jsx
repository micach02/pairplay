import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, ChevronDown, Clock, Flame, Hourglass, Lock, Mail, Send } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Hero, { HeroChip } from '@/components/common/Hero'
import { Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, Skeleton } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'
import { shownName, useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { fetchDailyHistory, fetchDailyState, fetchStreak, submitDailyResponse } from '@/services/couples/activityService'
import { dayjs, formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'
import { cn } from '@/utils/cn'

const STARTERS = ['I felt most loved when…', 'Honestly, I think…', 'A tiny thing I adore is…', 'Today I was grateful for…']
const MAX = 1000

/** Hours until the next question (questions change at midnight UTC). */
function hoursToNext(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  return Math.max(1, Math.ceil((next - now.getTime()) / 3600e3))
}

function AnswerCard({ name, src, text, mine, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, rotateY: 80 }}
      animate={{ opacity: 1, rotateY: 0 }}
      transition={{ delay, type: 'spring', stiffness: 200, damping: 20 }}
      style={{ transformPerspective: 800 }}
      className={cn('rounded-3xl border-t-4 bg-white p-5 shadow-soft', mine ? 'border-primary-500' : 'border-blush-400')}
    >
      <div className="mb-2 flex items-center gap-2">
        <Avatar name={name} src={src} size="sm" />
        <p className="font-extrabold">{mine ? 'You' : name}</p>
      </div>
      <p className="whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed">“{text}”</p>
    </motion.div>
  )
}

/** You answer -> partner answers -> reveal */
function Steps({ mine, theirs, revealed, partnerName }) {
  const steps = [
    { label: 'You answer', done: mine },
    { label: `${partnerName || 'Partner'} answers`, done: theirs },
    { label: 'Reveal together', done: revealed },
  ]
  const current = steps.findIndex((s) => !s.done)
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s.label} className={cn('flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center', s.done ? 'bg-success-soft/70' : i === current ? 'bg-primary-50 ring-2 ring-primary-200' : 'bg-white shadow-soft')}>
          <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold', s.done ? 'bg-success text-white' : 'bg-white text-primary-700 shadow-soft')} aria-hidden>
            {s.done ? <Check className="h-4 w-4" /> : i + 1}
          </span>
          <span className={cn('text-xs font-bold leading-tight', s.done ? 'text-success-deep' : 'text-ink-soft')}>{s.label}</span>
        </li>
      ))}
    </ol>
  )
}

/** The last seven days: a filled dot where you answered. */
function WeekStrip({ answered }) {
  const days = Array.from({ length: 7 }, (_, i) => dayjs().subtract(6 - i, 'day'))
  return (
    <Card className="!p-4" aria-label="Your last seven days">
      <div className="flex items-center justify-between gap-2">
        {days.map((d) => {
          const key = d.format('YYYY-MM-DD')
          const done = answered.has(key)
          const today = d.isSame(dayjs(), 'day')
          return (
            <div key={key} className="flex flex-1 flex-col items-center gap-1.5">
              <span className={cn('flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold', done ? 'bg-love-gradient text-white shadow-soft' : today ? 'border-2 border-dashed border-primary-300 text-primary-600' : 'bg-canvas text-ink-soft/60')} aria-label={`${d.format('dddd')}: ${done ? 'answered' : 'not answered'}`}>
                {done ? <Check className="h-4 w-4" aria-hidden /> : d.format('D')}
              </span>
              <span className={cn('text-[0.7rem] font-bold', today ? 'text-primary-700' : 'text-ink-soft')}>{d.format('dd')}</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function DailyContent() {
  useDocumentTitle('Daily question')
  const { profile } = useAuth()
  const { partner } = useCouple()
  const toast = useToast()
  const state = useAsync(fetchDailyState, [])
  const history = useAsync(() => fetchDailyHistory(30), [])
  const streak = useAsync(fetchStreak, [])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const s = state.data
  const partnerName = partner ? shownName(partner) : ''

  // Check for the partner's answer while this page is open
  useEffect(() => {
    if (!s || s.partner_answered) return
    const t = setInterval(() => document.visibilityState === 'visible' && state.reload(), 10000)
    return () => clearInterval(t)
  }, [s, state])

  const revealed = Boolean(s?.my_answer && s?.partner_answered && s?.partner_answer)
  const shown = useRevealEffect(revealed)

  const answeredDays = useMemo(() => {
    const set = new Set((history.data ?? []).map((h) => String(h.date).slice(0, 10)))
    if (s?.my_answer && s?.date) set.add(String(s.date).slice(0, 10))
    return set
  }, [history.data, s])

  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    try {
      playSound('submit')
      const next = await submitDailyResponse(text.trim())
      state.setData(next)
      setText('')
      history.reload()
      streak.reload()
      toast.success(next.partner_answered ? 'Revealed! 💞' : 'Saved. Your answer stays hidden until your partner answers too.')
    } catch (err) {
      toast.error(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const past = (history.data ?? []).filter((h) => h.date !== s?.date)
  const current = streak.data?.current ?? 0

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Hero eyebrow={s?.date ? formatDate(s.date, 'dddd, MMMM D') : undefined} title="Daily question" subtitle="One question a day. Reveal your answers together.">
        {current > 0 && <HeroChip icon={Flame}>{current}-day streak</HeroChip>}
        <HeroChip icon={Clock}>New question in {hoursToNext()}h</HeroChip>
      </Hero>

      {state.loading ? (
        <Skeleton className="h-64 w-full rounded-4xl" />
      ) : !s?.question ? (
        <EmptyState emoji="🌙" title="No question today" description="Check back tomorrow." />
      ) : (
        <>
          <Card className="relative overflow-hidden bg-soft-gradient" padded>
            <span className="pointer-events-none absolute -right-2 -top-6 select-none text-[8rem] font-extrabold leading-none text-primary-200/60" aria-hidden>”</span>
            {s.question.category && <Badge tone="purple" className="relative">{s.question.category}</Badge>}
            <h2 className="relative mt-3 text-2xl leading-snug sm:text-3xl">{s.question.question}</h2>
          </Card>

          <Steps mine={Boolean(s.my_answer)} theirs={Boolean(s.partner_answered)} revealed={revealed} partnerName={partnerName} />

          {!s.my_answer ? (
            <form onSubmit={submit} className="space-y-3">
              <Textarea label="Your answer" wrapperClassName="[&>label]:sr-only" rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write from the heart…" autoFocus />
              <div className="flex flex-wrap gap-2" aria-label="Need a start?">
                {STARTERS.map((st) => (
                  <button key={st} type="button" onClick={() => setText((t) => (t.trim() ? t : st + ' '))} className="rounded-full border border-primary-200 bg-white px-3 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-50">
                    {st}
                  </button>
                ))}
              </div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft"><Lock className="h-3.5 w-3.5" aria-hidden /> {partner ? `${partnerName} won't see it until they've answered too.` : 'Hidden until your partner answers.'}</p>
              <Button type="submit" variant="love" size="lg" full icon={Send} loading={busy} disabled={!text.trim()}>
                Submit my answer
              </Button>
            </form>
          ) : revealed ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2" aria-live="polite">
                <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine />
                {shown && <AnswerCard name={partnerName} src={partner?.avatar_url} text={s.partner_answer} delay={0.4} />}
              </div>
              {shown && (
                <Link to="/notes" className="flex items-center justify-center gap-2 rounded-2xl border border-primary-100 bg-white p-3 text-sm font-bold text-primary-700 shadow-soft hover:bg-primary-50">
                  <Mail className="h-4 w-4" aria-hidden /> Tell {partnerName || 'them'} what you thought in a love note
                </Link>
              )}
            </>
          ) : (
            <div aria-live="polite" className="space-y-3">
              <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine />
              <p className="flex items-center justify-center gap-2 rounded-2xl bg-white p-3 text-sm font-semibold text-ink-soft shadow-soft">
                <Hourglass className="h-4 w-4 animate-pulse" aria-hidden />
                {partner ? `Waiting for ${partnerName} to answer…` : 'Waiting for your partner to join and answer…'}
              </p>
            </div>
          )}
        </>
      )}

      <WeekStrip answered={answeredDays} />

      <section aria-label="Previous questions">
        <h2 className="mb-3 text-xl">Previous days</h2>
        {history.loading ? (
          <Skeleton className="h-24 w-full rounded-3xl" />
        ) : past.length ? (
          <ul className="space-y-3">
            {past.map((h) => (
              <li key={h.date}>
                <details className="group rounded-3xl bg-white shadow-soft open:ring-2 open:ring-primary-100">
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                    <span className="mt-0.5 shrink-0 rounded-xl bg-primary-50 px-2.5 py-1 text-center text-xs font-extrabold leading-tight text-primary-800">
                      {formatDate(h.date, 'MMM')}<br /><span className="text-base">{formatDate(h.date, 'D')}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-snug">{h.question}</span>
                      <span className="mt-1 flex gap-1.5">
                        <Badge tone="green">You ✓</Badge>
                        {h.partner_answer ? <Badge tone="green">{partnerName || 'Partner'} ✓</Badge> : <Badge tone="gray">No answer</Badge>}
                      </span>
                    </span>
                    <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-ink-soft transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                    <div className="rounded-2xl border-l-4 border-primary-400 bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">You</p><p className="whitespace-pre-wrap break-words font-semibold">{h.my_answer}</p></div>
                    <div className="rounded-2xl border-l-4 border-blush-400 bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">{partnerName}</p><p className="whitespace-pre-wrap break-words font-semibold">{h.partner_answer ?? 'No answer'}</p></div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Your answered questions will be kept here.</p>
        )}
      </section>
    </div>
  )
}

/** Fires a one-off celebration when the pair of answers flips to "revealed". */
function useRevealEffect(revealed) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!revealed) return setShown(false)
    const t = setTimeout(() => {
      setShown(true)
      playSound('reveal')
      celebrate({ count: 60, duration: 1800 })
    }, 600)
    return () => clearTimeout(t)
  }, [revealed])
  return shown
}

export default function DailyQuestions() {
  return (
    <RequireCouple feature="The daily question">
      <DailyContent />
    </RequireCouple>
  )
}
