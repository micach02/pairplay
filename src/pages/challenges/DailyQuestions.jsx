import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Hourglass, Lock, MessageCircleQuestion, Send } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, PageHeader, Skeleton } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'
import { shownName, useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { fetchDailyHistory, fetchDailyState, submitDailyResponse } from '@/services/couples/activityService'
import { formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'

function AnswerCard({ name, src, text, mine, delay = 0 }) {
  return (
    <motion.div initial={{ opacity: 0, rotateY: 80 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ delay, type: 'spring', stiffness: 200, damping: 20 }} style={{ transformPerspective: 800 }} className="rounded-3xl bg-white p-5 shadow-soft">
      <div className="mb-2 flex items-center gap-2">
        <Avatar name={name} src={src} size="sm" />
        <p className="font-extrabold">{mine ? 'You' : name}</p>
      </div>
      <p className="whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed">“{text}”</p>
    </motion.div>
  )
}

function DailyContent() {
  useDocumentTitle('Daily question')
  const { profile } = useAuth()
  const { partner } = useCouple()
  const toast = useToast()
  const state = useAsync(fetchDailyState, [])
  const history = useAsync(() => fetchDailyHistory(30), [])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const s = state.data

  // Check for the partner's answer while this page is open
  useEffect(() => {
    if (!s || s.partner_answered) return
    const t = setInterval(() => document.visibilityState === 'visible' && state.reload(), 10000)
    return () => clearInterval(t)
  }, [s, state])

  const revealed = Boolean(s?.my_answer && s?.partner_answered && s?.partner_answer)
  const shown = useRevealEffect(revealed)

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
      toast.success(next.partner_answered ? 'Revealed! 💞' : 'Saved. Your answer stays hidden until your partner answers too.')
    } catch (err) {
      toast.error(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader icon={MessageCircleQuestion} title="Daily question" subtitle="One question a day. Reveal your answers together." />

      {state.loading ? (
        <Skeleton className="h-64 w-full rounded-4xl" />
      ) : !s?.question ? (
        <EmptyState emoji="🌙" title="No question today" description="Check back tomorrow." />
      ) : (
        <>
          <Card className="bg-brand-gradient text-white [&_p]:text-white" padded>
            <div className="flex items-center justify-between">
              <Badge tone="white">{formatDate(s.date, 'ddd, MMM D')}</Badge>
              {s.question.category && <Badge tone="white">{s.question.category}</Badge>}
            </div>
            <h2 className="mt-4 text-2xl leading-snug sm:text-3xl">{s.question.question}</h2>
          </Card>

          {!s.my_answer ? (
            <form onSubmit={submit} className="space-y-3">
              <Textarea label="Your answer" wrapperClassName="[&>label]:sr-only" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write from the heart…" autoFocus />
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft"><Lock className="h-3.5 w-3.5" aria-hidden /> {partner ? `${shownName(partner)} won't see it until they've answered too.` : 'Hidden until your partner answers.'}</p>
              <Button type="submit" variant="love" size="lg" full icon={Send} loading={busy} disabled={!text.trim()}>
                Submit my answer
              </Button>
            </form>
          ) : revealed ? (
            <div className="grid gap-4 sm:grid-cols-2" aria-live="polite">
              <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine />
              {shown && <AnswerCard name={shownName(partner)} src={partner?.avatar_url} text={s.partner_answer} delay={0.4} />}
            </div>
          ) : (
            <Card className="text-center" aria-live="polite">
              <AnswerCard name={shownName(profile)} src={profile?.avatar_url} text={s.my_answer} mine />
              <p className="mt-4 flex items-center justify-center gap-2 font-semibold text-ink-soft">
                <Hourglass className="h-4 w-4 animate-pulse" aria-hidden />
                {partner ? `Waiting for ${shownName(partner)} to answer…` : 'Waiting for your partner to join and answer…'}
              </p>
            </Card>
          )}
        </>
      )}

      <section aria-label="Previous questions">
        <h2 className="mb-3 text-xl">Previous days</h2>
        {history.loading ? (
          <Skeleton className="h-24 w-full rounded-3xl" />
        ) : history.data?.filter((h) => h.date !== s?.date).length ? (
          <ul className="space-y-3">
            {history.data
              .filter((h) => h.date !== s?.date)
              .map((h) => (
                <li key={h.date}>
                  <details className="rounded-3xl bg-white p-4 shadow-soft">
                    <summary className="cursor-pointer font-extrabold">
                      <span className="mr-2 text-xs font-bold text-ink-soft">{formatDate(h.date, 'MMM D')}</span>
                      {h.question}
                    </summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">You</p><p className="whitespace-pre-wrap break-words font-semibold">{h.my_answer}</p></div>
                      <div className="rounded-2xl bg-canvas p-3 text-sm"><p className="text-xs font-bold text-ink-soft">{shownName(partner)}</p><p className="whitespace-pre-wrap break-words font-semibold">{h.partner_answer ?? 'No answer'}</p></div>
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
