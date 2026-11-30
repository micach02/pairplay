import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Gamepad2, Link2, RefreshCw, Send, UserPen, UserPlus, XCircle } from 'lucide-react'
import { AvatarPair } from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import CopyButton, { ShareButton } from '@/components/common/CopyButton'
import Input from '@/components/common/Input'
import { Badge, Card } from '@/components/common/Display'
import ConnectedSpace from '@/components/couple/ConnectedSpace'
import { ConfirmDialog } from '@/components/common/Modal'
import { useCouple, statusLabel } from '@/contexts/CoupleContext'
import { shownName, useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { updateCouple } from '@/services/couples/coupleService'
import { coupleSchema } from '@/utils/validation'
import { extractCode, inviteUrl, isValidInviteCode, prettyCode } from '@/utils/codes'
import { siteUrl } from '@/utils/env'
import { dayjs } from '@/utils/dates'
import { shareLinks } from '@/utils/share'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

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

const STEPS = ['Space created', 'Invitation sent', 'Connected']

/** Where you are in the three steps: created, invitation sent, connected. */
function Steps({ current }) {
  return (
    <ol className="flex items-center" aria-label="Progress">
      {STEPS.map((label, i) => {
        const done = i < current
        const now = i === current
        return (
          <li key={label} className={cn('flex items-center', i > 0 && 'flex-1')} aria-current={now ? 'step' : undefined}>
            {i > 0 && <span className={cn('mx-1 h-0.5 flex-1 rounded-full', done || now ? 'bg-white/70' : 'bg-white/25')} aria-hidden />}
            <span className="flex flex-col items-center gap-1 text-center">
              <span className={cn('flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold', done ? 'bg-white text-primary-700' : now ? 'bg-white/25 ring-2 ring-white' : 'bg-white/15 text-white/70')}>
                {done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
              </span>
              <span className={cn('text-[0.65rem] font-bold leading-tight sm:text-xs', !done && !now && 'text-white/70')}>{label}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function InvitePanel() {
  const { couple, newInvitation, unlink, status } = useCouple()
  const { profile } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const inv = couple.invitation
  const url = inv ? inviteUrl(siteUrl(), inv.code) : ''
  const who = shownName(profile)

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
    <div className="mx-auto max-w-2xl space-y-5">
      <Card className="overflow-hidden !p-0">
        <div className="bg-brand-gradient p-6 text-white sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Badge tone="white">{statusLabel(status)}</Badge>
              <h2 className="mt-3 text-2xl">Invite your partner</h2>
              <p className="mt-1 text-white/85">{couple.name} is ready. Share this once: it works for one person and expires in 48 hours.</p>
            </div>
            <AvatarPair size="md" a={{ name: who, src: profile?.avatar_url }} b={null} className="hidden shrink-0 sm:flex" />
          </div>
          <div className="mt-5"><Steps current={1} /></div>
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
              <div>
                <p className="mb-2 flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-ink-soft"><Send className="h-3.5 w-3.5" aria-hidden /> Send it with</p>
                <ul className="flex flex-wrap justify-center gap-2" aria-label="Send the invitation with">
                  {shareLinks(url, `${who} invited you to PairPlay 💜`).map((l) => (
                    <li key={l.key}>
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-full border border-primary-200 bg-white px-4 text-sm font-bold text-primary-700 hover:bg-primary-50">
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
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
          <p className="text-center text-xs text-ink-soft">This page updates by itself the moment your partner joins.</p>
        </div>
      </Card>

      <Card aria-label="While you wait">
        <h3 className="text-lg">While you wait</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          <li>
            <Link to="/profile/edit" className="flex h-full items-center gap-3 rounded-2xl bg-canvas p-3 hover:bg-primary-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary-600 shadow-soft"><UserPen className="h-5 w-5" aria-hidden /></span>
              <span><span className="block font-extrabold">Make your profile yours</span><span className="block text-xs font-semibold text-ink-soft">A photo and a bio your partner will see first.</span></span>
            </Link>
          </li>
          <li>
            <Link to="/games" className="flex h-full items-center gap-3 rounded-2xl bg-canvas p-3 hover:bg-primary-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary-600 shadow-soft"><Gamepad2 className="h-5 w-5" aria-hidden /></span>
              <span><span className="block font-extrabold">Try a game on this phone</span><span className="block text-xs font-semibold text-ink-soft">Together mode needs no account for the other person.</span></span>
            </Link>
          </li>
        </ul>
        <div className="mt-4 flex justify-center border-t border-primary-100 pt-4">
          <Button variant="dangerSoft" size="sm" icon={XCircle} onClick={() => setConfirmCancel(true)}>
            Cancel invitation
          </Button>
        </div>
      </Card>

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
    </div>
  )
}

const HOW = [
  ['1', 'Create a private space', 'Name it, and add the day you got together if you like.'],
  ['2', 'Send the invitation', 'One link or code, valid for one person, for 48 hours.'],
  ['3', 'Play, write and remember', 'Games, a daily question, love notes, photos, a bucket list and more.'],
]

export default function PairingPanel() {
  const { status } = useCouple()
  if (status === 'connected') return <ConnectedSpace />
  if (status === 'invitation_pending') return <InvitePanel />
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <ol className="grid gap-3 sm:grid-cols-3" aria-label="How it works">
        {HOW.map(([n, title, text]) => (
          <li key={n} className="flex items-start gap-3 rounded-3xl bg-white p-4 shadow-soft">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-love-gradient text-sm font-extrabold text-white" aria-hidden>{n}</span>
            <div>
              <p className="font-extrabold leading-tight">{title}</p>
              <p className="mt-0.5 text-xs font-semibold text-ink-soft">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="grid gap-5 md:grid-cols-2">
        <CreateCouple />
        <JoinWithCode />
      </div>
    </div>
  )
}
