import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Bell, KeyRound, Languages, LogOut, ShieldAlert, User, Volume2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Toggle } from '@/components/common/Input'
import { Card } from '@/components/common/Display'
import Hero from '@/components/common/Hero'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useSettings } from '@/contexts/SettingsContext'
import { usePrefs } from '@/contexts/PrefsContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { deleteAccount, updatePassword } from '@/services/auth/authService'
import { resetSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const NOTIFS = [
  ['notify_game_invites', 'Game invites', 'When your partner opens a room and invites you.'],
  ['notify_love_notes', 'Love notes', 'When a new note arrives.'],
  ['notify_daily_question', 'Daily question', 'When your partner has answered today.'],
  ['notify_event_reminders', 'Calendar reminders', 'Anniversaries, birthdays and your own dates.'],
  ['notify_streak', 'Streak nudges', 'A gentle reminder to connect. Never a guilt trip.'],
]

/** Which section is currently near the top of the viewport (for the side nav). */
function useScrollSpy(ids) {
  const [active, setActive] = useState(ids[0])
  const key = ids.join('|')
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean)
    if (!els.length || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setActive(hit.target.id)
      },
      { rootMargin: '-20% 0px -65% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return active
}

export default function Settings() {
  useDocumentTitle('Settings')
  const { settings, update } = useSettings()
  const { showHints, setShowHints, show18, setShow18 } = usePrefs()
  const { user, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const isPasswordUser = user?.app_metadata?.provider === 'email' || user?.identities?.some((i) => i.provider === 'email')
  const sections = [
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'display', label: 'Display & content', icon: Languages },
    { id: 'play', label: 'Play', icon: Volume2 },
    ...(isPasswordUser ? [{ id: 'security', label: 'Password', icon: KeyRound }] : []),
    { id: 'account', label: 'Account', icon: User },
    { id: 'danger', label: 'Delete account', icon: ShieldAlert, danger: true },
  ]
  const active = useScrollSpy(sections.map((x) => x.id))
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } })

  const change = (patch) => update(patch).catch((e) => toast.error(friendlyError(e)))

  const savePassword = async ({ password }) => {
    try {
      await updatePassword(password)
      toast.success('Password changed.')
      reset()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const doDelete = async () => {
    setDeleting(true)
    try {
      await deleteAccount()
      toast.success('Your account has been deleted. Take care 💜')
      navigate('/', { replace: true })
    } catch (e) {
      toast.error(friendlyError(e, 'We could not delete your account. Please try again or contact support.'))
      setDeleting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Hero title="Settings" subtitle="Notifications, sound, security and your data." />

      {/* Phone: a chip bar to jump between sections */}
      <nav aria-label="Settings sections" className="no-scrollbar sticky top-16 z-20 -mx-4 flex gap-2 overflow-x-auto bg-canvas/90 px-4 py-2 backdrop-blur lg:hidden">
        {sections.map((x) => (
          <button key={x.id} onClick={() => go(x.id)} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold', active === x.id ? 'border-primary-600 bg-primary-600 text-white' : x.danger ? 'border-danger/30 bg-white text-danger-deep' : 'border-primary-100 bg-white text-ink-soft')}>
            <x.icon className="h-3.5 w-3.5" aria-hidden /> {x.label}
          </button>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="sticky top-24 hidden self-start lg:block">
          <ul className="space-y-1">
            {sections.map((x) => (
              <li key={x.id}>
                <button onClick={() => go(x.id)} aria-current={active === x.id ? 'true' : undefined} className={cn('flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors', active === x.id ? 'bg-primary-600 text-white shadow-glow' : x.danger ? 'text-danger-deep hover:bg-danger-soft' : 'text-ink-soft hover:bg-white hover:text-primary-700')}>
                  <x.icon className="h-4 w-4" aria-hidden /> {x.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
      <Card id="notifications" className="scroll-mt-28">
        <h2 className="flex items-center gap-2 text-lg"><Bell className="h-5 w-5 text-primary-600" aria-hidden /> Notifications</h2>
        <div className="mt-2 divide-y divide-primary-100">
          {NOTIFS.map(([key, label, desc]) => (
            <Toggle key={key} label={label} description={desc} checked={settings[key]} onChange={(v) => change({ [key]: v })} />
          ))}
        </div>
      </Card>

      <Card id="display" className="scroll-mt-28">
        <h2 className="flex items-center gap-2 text-lg"><Languages className="h-5 w-5 text-primary-600" aria-hidden /> Display & content</h2>
        <p className="mt-1 text-xs text-ink-soft">These are saved on this device.</p>
        <div className="mt-3 space-y-1">
          <div className="divide-y divide-primary-100">
            <Toggle label="Show tips" description="Short notes under a question that explain local terms (like kamayan or pasalubong)." checked={showHints} onChange={setShowHints} />
            <Toggle label="Show adults-only games (18+)" description="Flirty and intimacy games, some openly about sex. Always skippable. Show them in the Games library only if you are both 18+ and both want them." checked={show18} onChange={setShow18} />
          </div>
        </div>
      </Card>

      <Card id="play" className="scroll-mt-28">
        <h2 className="flex items-center gap-2 text-lg"><Volume2 className="h-5 w-5 text-primary-600" aria-hidden /> Play</h2>
        <Toggle label="Sound effects" description="Small sounds for reveals and wins. Respects your device's reduced-motion setting." checked={settings.sound_effects} onChange={(v) => change({ sound_effects: v })} />
      </Card>

      {isPasswordUser && (
        <Card id="security" className="scroll-mt-28">
          <h2 className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-primary-600" aria-hidden /> Change password</h2>
          <form onSubmit={handleSubmit(savePassword)} className="mt-3 space-y-3" noValidate>
            <Input label="New password" type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
            <Input label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
            <Button type="submit" loading={isSubmitting}>Update password</Button>
          </form>
        </Card>
      )}

      <Card id="account" className="scroll-mt-28">
        <h2 className="flex items-center gap-2 text-lg"><User className="h-5 w-5 text-primary-600" aria-hidden /> Account</h2>
        <p className="mt-1 text-sm text-ink-soft">Signed in as <strong className="text-ink">{user?.email}</strong></p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" icon={LogOut} onClick={async () => { await signOut(); navigate('/') }}>Sign out</Button>
          <Button as={Link} to="/pair" variant="secondary">Couple space & unlinking</Button>
        </div>
        <p className="mt-4 text-xs text-ink-soft">
          Read our <Link to="/privacy" className="font-bold text-primary-700 underline">Privacy Policy</Link> and <Link to="/terms" className="font-bold text-primary-700 underline">Terms</Link>.
        </p>
      </Card>

      <Card id="danger" className="scroll-mt-28 border-danger/30 bg-gradient-to-br from-danger-soft/40 to-white">
        <h2 className="flex items-center gap-2 text-lg text-danger-deep"><ShieldAlert className="h-5 w-5" aria-hidden /> Delete my account</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Permanently removes your profile, settings, uploads and personal data. Your partner is unlinked. If you created your couple space, its shared notes, photos and answers are deleted with it. This cannot be undone.
        </p>
        <Button className="mt-4" variant="dangerSoft" onClick={() => setDeleteOpen(true)}>Delete account…</Button>
      </Card>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete your account?"
        description="This is permanent. Type DELETE to confirm."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Keep my account</Button>
            <Button variant="danger" disabled={confirmText !== 'DELETE'} loading={deleting} onClick={doDelete}>Delete forever</Button>
          </>
        }
      >
        <Input label="Type DELETE" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" data-autofocus />
      </Modal>
    </div>
  )
}
