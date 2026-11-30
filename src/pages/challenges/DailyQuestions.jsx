import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { BellRing, Check, Clock, Flame, Hourglass, Lock, MessageCircleHeart, Pencil, Send, Sparkles } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Hero, { HeroChip } from '@/components/common/Hero'
import { Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, Skeleton } from '@/components/common/Display'
import DailyStats from '@/components/daily/DailyStats'
import PastDays from '@/components/daily/PastDays'
import ReactionPicker from '@/components/daily/ReactionPicker'
import { followUpFor, noteAbout } from '@/data/dailyFollowUps'
import { useCouple } from '@/contexts/CoupleContext'
import { shownName, useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle, useLocalStorage } from '@/hooks/useMisc'
import { fetchDailyHistory, fetchDailyState, fetchStreak, nudgeDailyAnswer, reactDailyAnswer, submitDailyResponse } from '@/services/couples/activityService'
import { timeToNextQuestion, togetherRate, utcToday, weekSummary } from '@/utils/daily'
import { dayjs, formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'
import { cn } from '@/utils/cn'

const STARTERS = ['I felt most loved when…', 'Honestly, I think…', 'A tiny thing I adore is…', 'Today I was grateful for…']
const MAX = 1000
const PAGE = 30

function AnswerCard({ name, src, text, mine, reaction, reactionFrom, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, rotateY: 80 }}
      animate={{ opacity: 1, rotateY: 0 }}
      transition={{ delay, type: 'spring', stiffness: 200, damping: 20 }}
      style={{ transformPerspective: 800 }}
      className={cn('relative rounded-3xl border-t-4 bg-white p-5 shadow-soft', mine ? 'border-primary-500' : 'border-blush-400', reaction && 'pb-7')}
    >
      <div className="mb-2 flex items-center gap-2">
        <Avatar name={name} src={src} size="sm" />
        <p className="font-extrabold">{mine ? 'You' : name}</p>
      </div>
      <p className="whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed">“{text}”</p>
      {reaction && (
        <span className="absolute -bottom-3 right-4 flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-sm font-bold shadow-card" title={`${reactionFrom} reacted`}>
          <span className="text-lg" aria-hidden>{reaction}</span>
          <span className="text-xs text-ink-soft">{reactionFrom}</span>
        </span>
      )}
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

/** The last seven days: a filled dot where you answered, a heart where you both did. */
function WeekStrip({ week }) {
  const today = dayjs().format('YYYY-MM-DD')
  return (
    <Card className="!p-4" aria-label="Your last seven days">
      <div className="flex items-center justify-between gap-2">
        {week.days.map((key) => {
          const d = dayjs(key)
          const done = week.mine.has(key)
          const both = week.together.has(key)
          const isToday = key === today
          return (
            <div key={key} className="flex flex-1 flex-col items-center gap-1.5">
              <span className={cn('flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold', done ? 'bg-love-gradient text-white shadow-soft' : isToday ? 'border-2 border-dashed border-primary-300 text-primary-600' : 'bg-canvas text-ink-soft/60')} aria-label={`${d.format('dddd')}: ${both ? 'answered together' : done ? 'you answered' : 'not answered'}`}>
                {both ? <span aria-hidden>💞</span> : done ? <Check className="h-4 w-4" aria-hidden /> : d.format('D')}
              </span>
              <span className={cn('text-[0.7rem] font-bold', isToday ? 'text-primary-700' : 'text-ink-soft')}>{d.format('dd')}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-center text-xs font-bold text-ink-soft">
        {week.perfect ? 'A perfect week! 🔥 You answered all seven days.' : `${week.answered} of 7 days answered${week.togetherCount ? ` · ${week.togetherCount} together` : ''}`}
      </p>
    </Card>
  )
}

/**
 * The answer box. A new answer keeps a draft on this device (so leaving the page, a reload or a dropped connection
 * never loses what you wrote); editing starts from your saved answer.
 */
function AnswerForm({ date, initial = '', editing, partner, partnerName, busy, onSubmit, onCancel }) {
  const [draft, setDraft] = useLocalStorage(`pp_daily_draft_${date}`, '')
  const [edit, setEdit] = useState(initial)
  const text = editing ? edit : draft
  const setText = editing ? setEdit : setDraft
  // focus the box with the cursor at the END of what is already there (a saved draft, or the answer being edited);
  // plain autoFocus would leave the cursor at the start and scramble whatever you type next
  const box = useRef(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) onSubmit(text.trim(), () => setDraft(''))
      }}
      className="space-y-3"
    >
      <Textarea ref={box} label="Your answer" wrapperClassName="[&>label]:sr-only" rows={5} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write from the heart…" />
      {!editing && (
        <div className="flex flex-wrap gap-2" aria-label="Need a start?">
          {STARTERS.map((st) => (
            <button key={st} type="button" onClick={() => setText((t) => (t.trim() ? t : st + ' '))} className="rounded-full border border-primary-200 bg-white px-3 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-50">
              {st}
            </button>
          ))}
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {editing ? `You can change it until ${partnerName || 'your partner'} answers.` : partner ? `${partnerName} won't see it until they've answered too.` : 'Hidden until your partner answers.'}
          {!editing && text.trim() && <span className="ml-1 text-ink-soft/80">· Draft saved on this device</span>}
        </span>
      </p>
      <div className="flex gap-2">
        {editing && <Button type="button" variant="ghost" size="lg" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="love" size="lg" full icon={Send} loading={busy} disabled={!text.trim()}>
          {editing ? 'Save my answer' : 'Submit my answer'}
        </Button>
      </div>
    </form>
  )
}

/** Fires a one-off celebration the first time today's pair of answers is revealed on this device. */
function useRevealEffect(revealed, date) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!revealed) {
      setShown(false)
      return undefined
    }
    const t = setTimeout(() => {
      setShown(true)
      const key = `pp_daily_celebrated_${date}`
      try {
        if (localStorage.getItem(key)) return
        localStorage.setItem(key, '1')
      } catch {
        /* storage unavailable: celebrate anyway */
      }
      playSound('reveal')
      celebrate({ count: 60, duration: 1800 })
    }, 600)
    return () => clearTimeout(t)
  }, [revealed, date])
  return shown
}

function DailyContent() {
  useDocumentTitle('Daily question')
  const { profile } = useAuth()
  const { partner } = useCouple()
  const toast = useToast()
  const navigate = useNavigate()
  const [limit, setLimit] = useState(PAGE)
  const state = useAsync(fetchDailyState, [])
  const history = useAsync(() => fetchDailyHistory(limit), [limit])
  const streak = useAsync(fetchStreak, [])
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const s = state.data
  const date = s?.date ? String(s.date).slice(0, 10) : utcToday()
  const partnerName = partner ? shownName(partner) : ''
  const [nudged, setNudged] = useLocalStorage(`pp_daily_nudged_${date}`, false)
  const { reload: reloadState } = state
  const { reload: reloadHistory } = history
  const { reload: reloadStreak } = streak

  const waiting = Boolean(s?.my_answer && !s?.partner_answered)
  const revealed = Boolean(s?.my_answer && s?.partner_answered && s?.partner_answer)
  const shown = useRevealEffect(revealed, date)

  // The partner answers on their own device: check quietly (the page never flashes or loses what you typed)
  useEffect(() => {
    if (!waiting && !revealed) return undefined
    const t = setInterval(() => document.visibilityState === 'visible' && reloadState(), waiting ? 10000 : 30000)
    return () => clearInterval(t)
  }, [waiting, revealed, reloadState])

  // The countdown ticks, and a new question appears by itself when the day changes (also after the tab slept)
  useEffect(() => {
    const tick = () => {
      setNow(new Date())
      if (s?.date && utcToday() !== String(s.date).slice(0, 10) && document.visibilityState === 'visible') {
        reloadState()
        reloadHistory()
        reloadStreak()
        setEditing(false)
      }
    }
    const t = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [s?.date, reloadState, reloadHistory, reloadStreak])

  const hist = useMemo(() => history.data ?? [], [history.data])
  const week = useMemo(() => weekSummary(hist, s), [hist, s])
  const rate = useMemo(() => togetherRate(hist, s), [hist, s])
  const together = useMemo(() => new Set([...hist.filter((h) => h.partner_answer).map((h) => String(h.date).slice(0, 10)), ...(revealed ? [date] : [])]).size, [hist, revealed, date])
  const past = hist.filter((h) => String(h.date).slice(0, 10) !== date)
  const left = timeToNextQuestion(now)

  const submit = async (text, done) => {
    setBusy(true)
    try {
      playSound('submit')
      const next = await submitDailyResponse(text)
      state.setData(next)
      done?.()
      setEditing(false)
      reloadHistory()
      reloadStreak()
      toast.success(next.partner_answered ? 'Revealed! 💞' : editing ? 'Answer updated.' : 'Saved. Your answer stays hidden until your partner answers too.')
    } catch (err) {
      toast.error(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  const react = useCallback(
    async (emoji) => {
      const before = s?.reaction_given ?? null
      state.setData((d) => ({ ...d, reaction_given: emoji }))
      try {
        await reactDailyAnswer(emoji)
      } catch (err) {
        state.setData((d) => ({ ...d, reaction_given: before }))
        toast.error(friendlyError(err))
      }
    },
    [s?.reaction_given, state, toast],
  )

  const reactPast = async (d, emoji) => {
    history.setData((rows) => (rows ?? []).map((h) => (String(h.date).slice(0, 10) === d ? { ...h, reaction_given: emoji } : h)))
    try {
      await reactDailyAnswer(emoji, d)
    } catch (err) {
      toast.error(friendlyError(err))
      reloadHistory()
    }
  }

  const nudge = async () => {
    try {
      await nudgeDailyAnswer()
      setNudged(true)
      toast.success(`Reminder sent to ${partnerName || 'your partner'} 💌`)
    } catch (err) {
      if (/already_nudged/.test(String(err?.message))) setNudged(true)
      toast.error(friendlyError(err))
    }
  }

  const followUp = followUpFor(date)

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Hero eyebrow={s?.date ? formatDate(s.date, 'dddd, MMMM D') : undefined} title="Daily question" subtitle="One question a day. Reveal your answers together.">
        {(streak.data?.current ?? 0) > 0 && <HeroChip icon={Flame}>{streak.data.current}-day streak</HeroChip>}
        <HeroChip icon={Clock}>New question in {left.label}</HeroChip>
        {week.togetherCount > 0 && <HeroChip icon={MessageCircleHeart}>{week.togetherCount} together this week</HeroChip>}
      </Hero>

      {state.loading && !s ? (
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
            <>
              {s.partner_answered && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-3xl border border-blush-200 bg-gradient-to-r from-blush-50 to-white p-4 shadow-soft" role="status">
                  <Avatar name={partnerName} src={partner?.avatar_url} size="md" />
                  <p className="text-sm font-bold"><span className="font-extrabold">{partnerName} already answered 💬</span><br /><span className="text-ink-soft">Write yours to see what they said.</span></p>
                </motion.div>
              )}
              <AnswerForm key={date} date={date} partner={partner} partnerName={partnerName} busy={busy} onSubmit={submit} />
            </>
          ) : editing ? (
            <AnswerForm key={`edit-${date}`} date={date} initial={s.my_answer} editing partner={partner} partnerName={partnerName} busy={busy} onSubmit={submit} onCancel={() => setEditing(false)} />
          ) : revealed ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2" aria-live="polite">
                <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine reaction={s.reaction_received} reactionFrom={partnerName} />
                {shown && <AnswerCard name={partnerName} src={partner?.avatar_url} text={s.partner_answer} delay={0.4} reaction={s.reaction_given} reactionFrom="You" />}
              </div>
              {shown && (
                <>
                  <Card className="space-y-2" aria-label="React to their answer">
                    <p className="text-sm font-extrabold">How did {partnerName}'s answer make you feel?</p>
                    <ReactionPicker value={s.reaction_given} onPick={react} label={`React to ${partnerName}'s answer`} />
                  </Card>
                  <Card className="border-primary-200 bg-soft-gradient" aria-label="Talk about it">
                    <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-primary-700"><Sparkles className="h-4 w-4" aria-hidden /> Talk about it</p>
                    <p className="mt-2 text-lg font-extrabold leading-snug">{followUp}</p>
                    <Button className="mt-3" variant="secondary" size="sm" onClick={() => navigate('/notes', { state: { prefill: noteAbout(s.question.question, followUp) } })}>
                      Start a love note about it
                    </Button>
                  </Card>
                </>
              )}
            </>
          ) : (
            <div aria-live="polite" className="space-y-3">
              <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine />
              <p className="flex items-center justify-center gap-2 rounded-2xl bg-white p-3 text-sm font-semibold text-ink-soft shadow-soft">
                <Hourglass className="h-4 w-4 animate-pulse" aria-hidden />
                {partner ? `Waiting for ${partnerName} to answer…` : 'Waiting for your partner to join and answer…'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>Edit my answer</Button>
                {partner && (
                  <Button variant="secondary" size="sm" icon={BellRing} onClick={nudge} disabled={nudged}>
                    {nudged ? 'Reminder sent' : `Remind ${partnerName}`}
                  </Button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <WeekStrip week={week} />
      <DailyStats streak={streak.data} rate={rate} together={together} />

      <PastDays
        items={past}
        loading={history.loading && !history.data}
        partnerName={partnerName}
        onReact={reactPast}
        canLoadMore={hist.length >= limit && limit < 365}
        onLoadMore={() => setLimit((l) => Math.min(365, l + 60))}
      />
      <p className="text-center text-xs text-ink-soft">Looking for something to say? Try the <Link to="/notes" className="font-bold text-primary-700 underline">love notes</Link>.</p>
    </div>
  )
}

export default function DailyQuestions() {
  return (
    <RequireCouple feature="The daily question">
      <DailyContent />
    </RequireCouple>
  )
}
