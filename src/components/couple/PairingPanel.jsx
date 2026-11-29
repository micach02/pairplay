import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarClock, CalendarHeart, Gamepad2, Image as ImageIcon, Link2, Mail, MessageCircleQuestion, RefreshCw, Target, Unlink, UserPlus, Users, XCircle } from 'lucide-react'
import Avatar, { AvatarPair } from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import CopyButton, { ShareButton } from '@/components/common/CopyButton'
import Input from '@/components/common/Input'
import { Badge, Card } from '@/components/common/Display'
import Hero, { HeroChip } from '@/components/common/Hero'
import { ConfirmDialog } from '@/components/common/Modal'
import { useCouple, statusLabel } from '@/contexts/CoupleContext'
import { shownName } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { updateCouple } from '@/services/couples/coupleService'
import { eraseAllMemoryFiles } from '@/services/storage/memoryService'
import { coupleSchema } from '@/utils/validation'
import { extractCode, inviteUrl, isValidInviteCode, prettyCode } from '@/utils/codes'
import { siteUrl } from '@/utils/env'
import { daysTogether, dayjs, formatDate } from '@/utils/dates'
import { nextAnniversary, nextMonthsary } from '@/utils/calendar'
import { friendlyError } from '@/utils/errors'

function CreateCouple() {
  const couple = useCouple()
  const toast = useToast()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(coupleSchema), defaultValues: { name: '', anniversary: '' } })

  const onSubmit = async ({ name, anniversary }) => {
    try {
      const next = await couple.create(name)
      if (anniversary && next) await updateCouple(next.id, { anniversary })
      await couple.refresh()
      toast.success('Couple space created. Share the invitation with your partner!')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  return (
    <Card>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-gradient text-primary-700">
        <UserPlus className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-3 text-xl">Create your couple space</h2>
      <p className="mt-1 text-sm text-ink-soft">You'll get a private invitation link and code for your partner.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3" noValidate>
        <Input label="Couple name" placeholder="e.g. Sam & Alex" error={errors.name?.message} {...register('name')} />
        <Input label="Anniversary (optional)" type="date" max={dayjs().format('YYYY-MM-DD')} hint="Used for milestones and reminders." {...register('anniversary')} />
        <Button type="submit" variant="love" full loading={isSubmitting}>
          Create & get invitation
        </Button>
      </form>
    </Card>
  )
}

function JoinWithCode() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  return (
    <Card>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-gradient text-primary-700">
        <Link2 className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-3 text-xl">Got an invitation?</h2>
      <p className="mt-1 text-sm text-ink-soft">Paste the link your partner sent, or type their 8-character code.</p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          const code = extractCode(value)
          if (!isValidInviteCode(code)) return setError("That doesn't look like an invitation code.")
          navigate(`/join/${code}`)
        }}
      >
        <Input label="Invitation code or link" value={value} onChange={(e) => { setValue(e.target.value); setError('') }} placeholder="ABCD 2345" autoCapitalize="characters" autoComplete="off" error={error} />
        <Button type="submit" variant="primary" full>
          Continue
        </Button>
      </form>
    </Card>
  )
}

function InvitePanel() {
  const { couple, newInvitation, unlink, status } = useCouple()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const inv = couple.invitation
  const url = inv ? inviteUrl(siteUrl(), inv.code) : ''

  const regenerate = async () => {
    setBusy(true)
    try {
      await newInvitation()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  // Nothing is shared until the partner joins, so cancelling removes the pending space and leaves you free to
  // create a new one or join someone else's invitation.
  const cancelInvitation = async () => {
    setCancelling(true)
    try {
      await unlink(false)
      toast.success('Invitation cancelled. The code no longer works.')
      setConfirmCancel(false)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <Card className="overflow-hidden !p-0">
      <div className="bg-brand-gradient p-6 text-white sm:p-8">
        <Badge tone="white">{statusLabel(status)}</Badge>
        <h2 className="mt-3 text-2xl">Invite your partner</h2>
        <p className="mt-1 text-white/85">Share this once. It works for one person and expires in 48 hours.</p>
      </div>
      <div className="space-y-4 p-6 sm:p-8">
        {inv ? (
          <>
            <div className="text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-ink-soft">Invitation code</p>
              <p className="mt-1 text-4xl font-extrabold tracking-[0.18em] text-primary-700" aria-label={`Code ${inv.code.split('').join(' ')}`}>
                {prettyCode(inv.code)}
              </p>
              <p className="mt-1 text-xs font-semibold text-ink-soft">Expires {dayjs(inv.expires_at).fromNow()}</p>
            </div>
            <div className="break-all rounded-2xl bg-canvas p-3 text-center text-sm font-semibold text-ink-soft">{url}</div>
            <div className="flex flex-wrap justify-center gap-2">
              <CopyButton text={url} label="Copy link" variant="primary" />
              <CopyButton text={inv.code} label="Copy code" />
              <ShareButton title="Join me on PairPlay" text="I'd love to play together on PairPlay 💜" url={url} />
            </div>
            <div className="flex justify-center">
              <Button variant="ghost" size="sm" icon={RefreshCw} loading={busy} onClick={regenerate}>
                Make a new code (cancels this one)
              </Button>
            </div>
          </>
        ) : (
          <div className="text-center">
            <p className="font-semibold text-ink-soft">Your last invitation expired or was cancelled.</p>
            <Button className="mt-4" variant="love" icon={RefreshCw} loading={busy} onClick={regenerate}>
              Create a new invitation
            </Button>
          </div>
        )}
        <div className="flex justify-center border-t border-primary-100 pt-4">
          <Button variant="dangerSoft" size="sm" icon={XCircle} onClick={() => setConfirmCancel(true)}>
            Cancel invitation
          </Button>
        </div>
        <p className="text-center text-xs text-ink-soft">This page updates automatically when your partner joins.</p>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={cancelInvitation}
        loading={cancelling}
        danger
        title="Cancel this invitation?"
        description="The code and link stop working right away, and your pending couple space is removed. Nothing has been shared yet, so nothing is lost. You can create a new space or join your partner's invitation any time."
        confirmLabel="Yes, cancel it"
        cancelLabel="Keep it"
      />
    </Card>
  )
}

function ConnectedPanel() {
  const { couple, partner, me, partnerOnline, refresh, unlink } = useCouple()
  const toast = useToast()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const [erase, setErase] = useState(false)
  const [busy, setBusy] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(coupleSchema), defaultValues: { name: couple.name, anniversary: couple.anniversary || '' } })

  const days = daysTogether(couple.anniversary)
  const nextMs = nextMonthsary(couple.anniversary)
  const nextAnn = nextAnniversary(couple.anniversary)

  const save = async (v) => {
    try {
      await updateCouple(couple.id, { name: v.name, anniversary: v.anniversary || null })
      await refresh()
      toast.success('Saved.')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const doUnlink = async () => {
    setBusy(true)
    try {
      if (erase) await eraseAllMemoryFiles(couple.id)
      await unlink(erase)
      toast.success('You are unlinked. Your personal account is unchanged.')
      setConfirm(false)
      navigate('/pair')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Hero
        eyebrow="Your couple space"
        title={couple.name}
        subtitle={`${shownName(me)} & ${shownName(partner)} · ${partnerOnline ? `${shownName(partner)} is online 🟢` : `${shownName(partner)} is offline`}`}
        aside={
          <AvatarPair
            size="lg"
            a={{ name: shownName(me), src: me?.avatar_url, online: true }}
            b={{ name: shownName(partner), src: partner?.avatar_url, online: partnerOnline }}
          />
        }
      >
        {days !== null && days >= 0 && (
          <HeroChip icon={CalendarHeart}>{days.toLocaleString()} days together · since {formatDate(couple.anniversary)}</HeroChip>
        )}
        {nextMs && <HeroChip icon={CalendarClock}>{nextMs.n}-month monthsary {nextMs.left === 0 ? 'today' : `in ${nextMs.left} day${nextMs.left === 1 ? '' : 's'}`}</HeroChip>}
      </Hero>

      {couple.anniversary ? (
        <ul className="grid grid-cols-3 gap-3" aria-label="Together in numbers">
          {[
            [days !== null && days >= 0 ? days.toLocaleString() : '-', 'days together'],
            [nextMs ? (nextMs.left === 0 ? 'Today' : `${nextMs.left}d`) : '-', nextMs ? `to the ${nextMs.n}-month monthsary` : 'next monthsary'],
            [nextAnn ? (nextAnn.left === 0 ? 'Today' : `${nextAnn.left}d`) : '-', nextAnn && nextAnn.years >= 1 ? `to your ${nextAnn.years}-year anniversary` : 'to your anniversary'],
          ].map(([big, label]) => (
            <li key={label} className="rounded-3xl bg-white p-4 text-center shadow-soft">
              <p className="text-2xl font-extrabold tabular-nums text-primary-700 sm:text-3xl">{big}</p>
              <p className="mt-0.5 text-xs font-bold leading-tight text-ink-soft">{label}</p>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="bg-soft-gradient">
          <p className="text-sm font-semibold">Add the date you got together below to see your days together and every monthsary and anniversary on the calendar.</p>
        </Card>
      )}

      <nav aria-label="Shared space shortcuts" className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {[
          [MessageCircleQuestion, 'Daily', '/daily'], [Mail, 'Notes', '/notes'], [ImageIcon, 'Memories', '/memories'],
          [CalendarHeart, 'Calendar', '/calendar'], [Target, 'Challenges', '/challenges'], [Gamepad2, 'Play', '/games'],
        ].map(([Icon, label, to]) => (
          <Link key={to} to={to} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 text-center text-xs font-extrabold text-ink shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-600"><Icon className="h-5 w-5" aria-hidden /></span>
            {label}
          </Link>
        ))}
      </nav>

      <Card>
        <h3 className="text-lg">Couple details</h3>
        <form onSubmit={handleSubmit(save)} className="mt-3 grid gap-3 sm:grid-cols-2" noValidate>
          <Input label="Couple name" error={errors.name?.message} {...register('name')} />
          <Input label="Anniversary" type="date" max={dayjs().format('YYYY-MM-DD')} {...register('anniversary')} />
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="flex items-center gap-2 text-lg">
          <Users className="h-5 w-5 text-primary-600" aria-hidden /> Members
        </h3>
        <ul className="mt-3 space-y-2">
          {[me, partner].map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
              <Avatar name={shownName(m)} src={m.avatar_url} size="md" online={m.id === me.id ? true : partnerOnline} />
              <div className="flex-1">
                <p className="font-extrabold">{shownName(m)}{m.id === me.id && <span className="ml-1 text-xs font-bold text-ink-soft">(you)</span>}</p>
                <p className="text-xs font-semibold text-ink-soft">{m.role === 'owner' ? 'Created the space' : 'Joined by invitation'}</p>
              </div>
              <Link to={m.id === me.id ? '/profile' : '/profile/partner'} className="rounded-xl px-3 py-1.5 text-xs font-extrabold text-primary-700 hover:bg-white">View profile</Link>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="border-danger/20 bg-gradient-to-br from-danger-soft/30 to-white">
        <h3 className="text-lg">Unlink</h3>
        <p className="mt-1 text-sm text-ink-soft">
          Ends the connection for both of you. Your accounts and personal settings stay exactly as they are. You can choose whether to erase shared data.
        </p>
        <Button className="mt-4" variant="dangerSoft" icon={Unlink} onClick={() => setConfirm(true)}>
          Unlink from {shownName(partner)}
        </Button>
      </Card>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doUnlink}
        loading={busy}
        danger
        title={`Unlink from ${shownName(partner)}?`}
        description="Shared games, notes and memories will no longer be accessible to either of you unless you reconnect."
        confirmLabel="Yes, unlink"
      >
        <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-danger-soft/60 p-3 text-sm">
          <input type="checkbox" checked={erase} onChange={(e) => setErase(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-danger/40 text-danger focus:ring-danger/30" />
          <span>
            <strong>Also permanently erase</strong> our shared love notes, memories (photos), daily answers, challenge history and custom questions. This can't be undone.
          </span>
        </label>
      </ConfirmDialog>
    </div>
  )
}

export default function PairingPanel() {
  const { status } = useCouple()
  if (status === 'connected') return <ConnectedPanel />
  if (status === 'invitation_pending') return <InvitePanel />
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <CreateCouple />
      <JoinWithCode />
    </div>
  )
}
