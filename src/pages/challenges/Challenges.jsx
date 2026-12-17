import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, CheckCircle2, Lock, PartyPopper, Plus, Sparkles, Target, Trash2, Trophy } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, ProgressBar, Skeleton } from '@/components/common/Display'
import Hero, { HeroChip } from '@/components/common/Hero'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import Tabs from '@/components/common/Tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { completeChallenge, createCustomChallenge, deleteCustomChallenge, fetchChallenges } from '@/services/couples/activityService'
import { challengeSchema } from '@/utils/validation'
import { formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'
import { celebrate } from '@/utils/confetti'
import { playSound } from '@/utils/sound'

const CHALLENGE_NOTE_MAX = 2000                 // matches the database limit (migration 11)
const KIND_LABEL = { daily: 'Daily', weekly: 'Weekly', anytime: 'Anytime', monthsary: 'Monthsary', anniversary: 'Anniversary' }
const KIND_TONE = { daily: 'pink', weekly: 'purple', monthsary: 'pink', anniversary: 'amber' }
const occasionName = (o) => (o.kind === 'anniversary' ? `${o.n}-year anniversary` : `${o.n}-month monthsary`)

function occasionHeadline(o) {
  const name = occasionName(o)
  if (o.days_away === 0) return `Happy ${name}! 🎉`
  if (o.days_away > 0) return `Your ${name} is in ${o.days_away} day${o.days_away === 1 ? '' : 's'}`
  return `Your ${name} was ${-o.days_away} day${o.days_away === -1 ? '' : 's'} ago`
}

/** Special challenges for the couple's monthsary / anniversary. The server decides when they unlock (within 3 days either side). */
function OccasionSection({ d, onComplete }) {
  if (!d.has_anniversary) {
    return (
      <Card className="flex flex-col items-start gap-3 bg-soft-gradient sm:flex-row sm:items-center" data-testid="occasion-setup">
        <span className="text-3xl" aria-hidden>💞</span>
        <div className="flex-1">
          <h2 className="text-lg">Monthsary &amp; anniversary challenges</h2>
          <p className="text-sm text-ink-soft">Set the date you got together to unlock special challenges around every monthsary and anniversary.</p>
        </div>
        <Button as={Link} to="/pair" variant="love" size="sm">Set our anniversary</Button>
      </Card>
    )
  }
  const o = d.occasion
  if (!o) return null
  const special = d.challenges.filter((c) => c.kind === o.kind)
  return (
    <section aria-label="Special occasion challenges" className="space-y-3" data-testid="occasion-section">
      <Card className={o.active ? 'border-blush-300 bg-soft-gradient' : ''}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-3xl" aria-hidden>{o.kind === 'anniversary' ? '💍' : '💞'}</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug">{occasionHeadline(o)}</h2>
            <p className="text-sm text-ink-soft">
              {o.active ? 'Special challenges are open for both of you. Do them together!' : 'Special challenges unlock 3 days before and stay open 3 days after.'}
            </p>
          </div>
          {o.active ? <Badge tone="pink" icon={PartyPopper}>Open now</Badge> : <Badge tone="gray" icon={Lock}>Locked</Badge>}
        </div>
      </Card>
      {o.active ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {special.map((c) => <ChallengeCard key={c.id} c={c} featured onComplete={onComplete} />)}
        </div>
      ) : (
        <p className="px-1 text-sm font-semibold text-ink-soft">{special.length} special {o.kind} challenges are waiting for you.</p>
      )}
    </section>
  )
}

const KIND_ICON = { daily: '🌤️', weekly: '📅', anytime: '✨', monthsary: '💞', anniversary: '💍' }
const LEVELS = [
  { at: 0, name: 'Sparks', icon: '✨' },
  { at: 100, name: 'Flame', icon: '🔥' },
  { at: 250, name: 'Glow', icon: '🌟' },
  { at: 500, name: 'Radiant', icon: '💫' },
  { at: 1000, name: 'Soulmates', icon: '💞' },
]
function levelFor(points) {
  let i = 0
  while (i < LEVELS.length - 1 && points >= LEVELS[i + 1].at) i++
  const cur = LEVELS[i]
  const next = LEVELS[i + 1] ?? null
  return { cur, next, n: i + 1, into: points - cur.at, span: next ? next.at - cur.at : 1 }
}

function Pip({ done, label }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold', done ? 'bg-success-soft text-success-deep' : 'bg-canvas text-ink-soft')}>
      <span className={cn('flex h-4 w-4 items-center justify-center rounded-full', done ? 'bg-success text-white' : 'border border-dashed border-ink-soft/40')} aria-hidden>
        {done && <Check className="h-3 w-3" />}
      </span>
      {label}
    </span>
  )
}

function ChallengeCard({ c, featured, onComplete, onDelete }) {
  const both = c.my_done && c.partner_done
  return (
    <Card className={cn('flex flex-col', featured && 'border-primary-200 bg-soft-gradient', both && 'border-success/40')}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-soft" aria-hidden>{KIND_ICON[c.kind] ?? '🎯'}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={KIND_TONE[c.kind] ?? 'gray'}>{(featured && { daily: "Today's daily", weekly: "This week's challenge" }[c.kind]) || KIND_LABEL[c.kind]}</Badge>
            <Badge tone="amber">+{c.points} pts</Badge>
            {c.is_custom && <Badge tone="pink">💜 Yours</Badge>}
          </div>
          <h3 className="mt-1.5 text-lg leading-snug">{c.title}</h3>
        </div>
      </div>
      {c.description && <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{c.description}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <div className="flex flex-wrap gap-1.5">
          <Pip done={c.my_done} label="You" />
          <Pip done={c.partner_done} label="Partner" />
        </div>
        <div className="flex gap-2">
          {c.is_custom && onDelete && (
            <Button variant="ghost" size="sm" icon={Trash2} onClick={() => onDelete(c)} aria-label={`Delete ${c.title}`}>
              <span className="sr-only">Delete</span>
            </Button>
          )}
          <Button size="sm" variant={c.my_done ? 'secondary' : 'primary'} disabled={c.my_done || c.locked} onClick={() => onComplete(c)}>
            {c.my_done ? 'Completed ✓' : c.locked ? 'Locked 🔒' : 'Mark complete'}
          </Button>
        </div>
      </div>
    </Card>
  )
}

function ChallengesContent() {
  useDocumentTitle('Challenges')
  const { user } = useAuth()
  const { couple } = useCouple()
  const toast = useToast()
  const data = useAsync(fetchChallenges, [])
  const [tab, setTab] = useState('today')
  const [kind, setKind] = useState('all')
  const [completing, setCompleting] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const d = data.data

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(challengeSchema), defaultValues: { title: '', description: '', kind: 'anytime', points: 10 } })

  const complete = async () => {
    setBusy(true)
    try {
      const res = await completeChallenge(completing.id, note)
      if (res.status === 'completed') {
        playSound('win')
        celebrate({ count: 90, duration: 2200 })
        toast.success(`Challenge complete! +${res.points} points ✨`)
      }
      setCompleting(null)
      setNote('')
      data.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const create = async (v) => {
    try {
      await createCustomChallenge({ coupleId: couple.id, userId: user.id, ...v })
      toast.success('Custom challenge added.')
      reset()
      setCreating(false)
      data.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const all = d?.challenges ?? []
  const daily = all.find((c) => c.id === d?.daily_id)
  const weekly = all.find((c) => c.id === d?.weekly_id)
  const list = all.filter((c) => kind === 'all' || c.kind === kind)
  const custom = all.filter((c) => c.is_custom)

  return (
    <div className="space-y-6">
      {(() => {
        const total = d?.total_points ?? 0
        const lv = levelFor(total)
        return (
          <Hero
            title="Couple challenges"
            subtitle="Small missions that bring you closer. Points are just for fun."
            actions={<Button variant="white" icon={Plus} onClick={() => setCreating(true)}>New challenge</Button>}
            aside={
              <div className="rounded-3xl bg-white/15 p-4 text-center backdrop-blur sm:min-w-44" aria-label={`Level ${lv.n}: ${lv.cur.name}`}>
                <p className="text-3xl" aria-hidden>{lv.cur.icon}</p>
                <p className="text-xs font-bold uppercase tracking-widest text-white/80">Level {lv.n}</p>
                <p className="text-xl font-extrabold">{lv.cur.name}</p>
              </div>
            }
          >
            <HeroChip icon={Trophy}>{d ? d.total_points : 0} points together</HeroChip>
            <HeroChip icon={Sparkles}>{d ? d.my_points : 0} yours</HeroChip>
            <div className="mt-1 w-full min-w-56">
              <ProgressBar value={lv.next ? lv.into : 1} max={lv.next ? lv.span : 1} label="Progress to the next level" className="bg-white/25" />
              <p className="mt-1 text-xs font-semibold text-white/85">{lv.next ? `${lv.next.at - total} points to ${lv.next.name} ${lv.next.icon}` : 'Top level reached. You two are soulmates 💞'}</p>
            </div>
          </Hero>
        )
      })()}

      <Tabs
        value={tab}
        onChange={setTab}
        label="Challenge sections"
        tabs={[
          { value: 'today', label: 'Today & this week', icon: Target },
          { value: 'all', label: 'All', count: all.length },
          { value: 'mine', label: 'Ours', count: custom.length },
          { value: 'history', label: 'History', icon: Trophy },
        ]}
      />

      {data.loading ? (
        <Skeleton className="h-48 w-full rounded-3xl" />
      ) : tab === 'today' ? (
        <div className="space-y-6">
          <OccasionSection d={d} onComplete={setCompleting} />
          <div className="grid gap-4 md:grid-cols-2">
            {daily ? <ChallengeCard c={daily} featured onComplete={setCompleting} /> : <EmptyState emoji="🌤️" title="No daily challenge" />}
            {weekly ? <ChallengeCard c={weekly} featured onComplete={setCompleting} /> : <EmptyState emoji="📅" title="No weekly challenge" />}
          </div>
          {d?.pool && (
            <p className="text-center text-xs font-semibold text-ink-soft" data-testid="rotation-note">
              A fresh one every day and every week: {d.pool.daily} daily and {d.pool.weekly} weekly challenges take turns, and none comes round again until the whole list has been used.
            </p>
          )}
        </div>
      ) : tab === 'all' ? (
        <>
          <div className="max-w-xs">
            <Select label="Show" value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: 'all', label: 'All kinds' }, { value: 'daily', label: "Today's daily" }, { value: 'weekly', label: "This week's challenge" }, { value: 'anytime', label: 'Anytime' }, ...(d?.occasion ? [{ value: d.occasion.kind, label: KIND_LABEL[d.occasion.kind] }] : [])]} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {list.map((c) => <ChallengeCard key={c.id} c={c} onComplete={setCompleting} onDelete={setToDelete} />)}
          </div>
        </>
      ) : tab === 'mine' ? (
        custom.length ? (
          <div className="grid gap-4 md:grid-cols-2">{custom.map((c) => <ChallengeCard key={c.id} c={c} onComplete={setCompleting} onDelete={setToDelete} />)}</div>
        ) : (
          <EmptyState emoji="✍️" title="No custom challenges yet" description="Make up your own: a recipe to cook, a place to visit, a joke to tell." action={<Button icon={Plus} onClick={() => setCreating(true)}>Create one</Button>} />
        )
      ) : d.history.length ? (
        <ol className="relative space-y-3 border-l-2 border-primary-100 pl-6">
          {d.history.map((h) => (
            <li key={h.id} className="relative flex items-start gap-3 rounded-2xl bg-white p-3 shadow-soft">
              <span className={cn('absolute -left-[2.1rem] top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs shadow-soft', h.mine ? 'bg-primary-500' : 'bg-blush-400')} aria-hidden>
                {h.mine ? '🙋' : '💞'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{h.title}</p>
                <p className="text-xs font-semibold text-ink-soft">{h.mine ? 'You' : 'Your partner'} · {formatDate(h.completed_on)}</p>
                {h.note && <p className="mt-1.5 whitespace-pre-wrap break-words rounded-xl bg-canvas p-2.5 text-sm font-medium leading-relaxed text-ink">{h.note}</p>}
              </div>
              <Badge tone="amber">+{h.points}</Badge>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState emoji="🏆" title="No history yet" description="Completed challenges will be listed here." />
      )}

      <Modal
        open={Boolean(completing)}
        onClose={() => setCompleting(null)}
        title="Mark as complete"
        description={completing?.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCompleting(null)}>Cancel</Button>
            <Button onClick={complete} loading={busy}>Complete ✨</Button>
          </>
        }
      >
        <Textarea label="Add a note or a message (optional)" rows={7} maxLength={CHALLENGE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="How did it go? You can write a whole letter here." hint="Your partner sees this with the challenge in your history." />
      </Modal>

      <Modal open={creating} onClose={() => setCreating(false)} title="Create a challenge" description="Only you two will see it.">
        <form onSubmit={handleSubmit(create)} className="space-y-3" noValidate>
          <Input label="Title" error={errors.title?.message} {...register('title')} />
          <Textarea label="Description (optional)" rows={2} maxLength={500} error={errors.description?.message} {...register('description')} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Repeats" options={[{ value: 'anytime', label: 'Anytime (once)' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }]} {...register('kind')} />
            <Input label="Points" type="number" min={0} max={100} error={errors.points?.message} {...register('points')} />
          </div>
          <Button type="submit" variant="love" full loading={isSubmitting}>Add challenge</Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        title="Delete this challenge?"
        description="Past completions are removed with it."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await deleteCustomChallenge(toDelete.id)
            setToDelete(null)
            data.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          }
        }}
      />
    </div>
  )
}

export default function Challenges() {
  return (
    <RequireCouple feature="Couple challenges">
      <ChallengesContent />
    </RequireCouple>
  )
}
