import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Lock, PartyPopper, Plus, Target, Trash2, Trophy } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, PageHeader, Skeleton } from '@/components/common/Display'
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
        <div className="grid gap-4 md:grid-cols-2">
          {special.map((c) => <ChallengeCard key={c.id} c={c} featured onComplete={onComplete} />)}
        </div>
      ) : (
        <p className="px-1 text-sm font-semibold text-ink-soft">{special.length} special {o.kind} challenges are waiting for you.</p>
      )}
    </section>
  )
}

function ChallengeCard({ c, featured, onComplete, onDelete }) {
  return (
    <Card className={featured ? 'border-primary-200 bg-soft-gradient' : ''}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={KIND_TONE[c.kind] ?? 'gray'}>{featured && (c.kind === 'daily' || c.kind === 'weekly') ? `Today's ${KIND_LABEL[c.kind].toLowerCase()}` : KIND_LABEL[c.kind]}</Badge>
        <Badge tone="amber">+{c.points} pts</Badge>
        {c.is_custom && <Badge tone="pink">💜 Yours</Badge>}
      </div>
      <h3 className="mt-2 text-lg leading-snug">{c.title}</h3>
      {c.description && <p className="mt-1 text-sm text-ink-soft">{c.description}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {c.my_done && <Badge tone="green" icon={CheckCircle2}>You did it</Badge>}
          {c.partner_done && <Badge tone="green" icon={CheckCircle2}>Partner did it</Badge>}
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
      <PageHeader
        icon={Target}
        title="Couple challenges"
        subtitle="Small missions that bring you closer. Points are just for fun."
        actions={<Button variant="love" icon={Plus} onClick={() => setCreating(true)}>New challenge</Button>}
      />

      {d && (
        <div className="grid grid-cols-2 gap-3">
          <Card className="text-center"><p className="text-3xl font-extrabold tabular-nums">{d.total_points}</p><p className="text-xs font-bold text-ink-soft">Our points</p></Card>
          <Card className="text-center"><p className="text-3xl font-extrabold tabular-nums">{d.my_points}</p><p className="text-xs font-bold text-ink-soft">Your points</p></Card>
        </div>
      )}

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
        </div>
      ) : tab === 'all' ? (
        <>
          <div className="max-w-xs">
            <Select label="Show" value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: 'all', label: 'All kinds' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'anytime', label: 'Anytime' }, ...(d?.occasion ? [{ value: d.occasion.kind, label: KIND_LABEL[d.occasion.kind] }] : [])]} />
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
        <ul className="space-y-2">
          {d.history.map((h) => (
            <li key={h.id} className="flex items-start gap-3 rounded-2xl bg-white p-3 shadow-soft">
              <span className="text-2xl" aria-hidden>{h.mine ? '🙋' : '💞'}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{h.title}</p>
                <p className="text-xs font-semibold text-ink-soft">{h.mine ? 'You' : 'Your partner'} · {formatDate(h.completed_on)}</p>
                {h.note && <p className="mt-1.5 whitespace-pre-wrap break-words rounded-xl bg-canvas p-2.5 text-sm font-medium leading-relaxed text-ink">{h.note}</p>}
              </div>
              <Badge tone="amber">+{h.points}</Badge>
            </li>
          ))}
        </ul>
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
