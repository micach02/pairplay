import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Bell, KeyRound, Languages, LogOut, Settings as SettingsIcon, ShieldAlert, Volume2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Toggle } from '@/components/common/Input'
import { Card, PageHeader } from '@/components/common/Display'
import Modal from '@/components/common/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useSettings } from '@/contexts/SettingsContext'
import { usePrefs } from '@/contexts/PrefsContext'
import { LANGS } from '@/data/strings'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { deleteAccount, updatePassword } from '@/services/auth/authService'
import { resetSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'

const NOTIFS = [
  ['notify_game_invites', 'Game invites', 'When your partner opens a room and invites you.'],
  ['notify_love_notes', 'Love notes', 'When a new note arrives.'],
  ['notify_daily_question', 'Daily question', 'When your partner has answered today.'],
  ['notify_event_reminders', 'Calendar reminders', 'Anniversaries, birthdays and your own dates.'],
  ['notify_streak', 'Streak nudges', 'A gentle reminder to connect. Never a guilt trip.'],
]

export default function Settings() {
  useDocumentTitle('Settings')
  const { settings, update } = useSettings()
  const { lang, setLang, showHints, setShowHints, show18, setShow18 } = usePrefs()
  const { user, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const isPasswordUser = user?.app_metadata?.provider === 'email' || user?.identities?.some((i) => i.provider === 'email')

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
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader icon={SettingsIcon} title="Settings" subtitle="Notifications, sound, security and your data." />

      <Card>
        <h2 className="flex items-center gap-2 text-lg"><Bell className="h-5 w-5 text-primary-600" aria-hidden /> Notifications</h2>
        <div className="mt-2 divide-y divide-primary-100">
          {NOTIFS.map(([key, label, desc]) => (
            <Toggle key={key} label={label} description={desc} checked={settings[key]} onChange={(v) => change({ [key]: v })} />
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 text-lg"><Languages className="h-5 w-5 text-primary-600" aria-hidden /> Display & content</h2>
        <p className="mt-1 text-xs text-ink-soft">These are saved on this device.</p>
        <div className="mt-3 space-y-1">
          <Select label="App labels" value={lang} onChange={(e) => setLang(e.target.value)} options={LANGS} hint="Bisaya-flavored labels for menus and game buttons. Game questions are unaffected." />
          <div className="divide-y divide-primary-100">
            <Toggle label="English hints" description="Show an English translation under Bisaya questions." checked={showHints} onChange={setShowHints} />
            <Toggle label="Show adults-only games (18+)" description="Flirty, never explicit, and always skippable. Show them in the Games library only if you are both 18+ and comfortable." checked={show18} onChange={setShow18} />
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 text-lg"><Volume2 className="h-5 w-5 text-primary-600" aria-hidden /> Play</h2>
        <Toggle label="Sound effects" description="Small sounds for reveals and wins. Respects your device's reduced-motion setting." checked={settings.sound_effects} onChange={(v) => change({ sound_effects: v })} />
      </Card>

      {isPasswordUser && (
        <Card>
          <h2 className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-primary-600" aria-hidden /> Change password</h2>
          <form onSubmit={handleSubmit(savePassword)} className="mt-3 space-y-3" noValidate>
            <Input label="New password" type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
            <Input label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
            <Button type="submit" loading={isSubmitting}>Update password</Button>
          </form>
        </Card>
      )}

      <Card>
        <h2 className="text-lg">Account</h2>
        <p className="mt-1 text-sm text-ink-soft">Signed in as <strong className="text-ink">{user?.email}</strong></p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" icon={LogOut} onClick={async () => { await signOut(); navigate('/') }}>Sign out</Button>
          <Button as={Link} to="/pair" variant="secondary">Couple space & unlinking</Button>
        </div>
        <p className="mt-4 text-xs text-ink-soft">
          Read our <Link to="/privacy" className="font-bold text-primary-700 underline">Privacy Policy</Link> and <Link to="/terms" className="font-bold text-primary-700 underline">Terms</Link>.
        </p>
      </Card>

      <Card className="border-danger/30">
        <h2 className="flex items-center gap-2 text-lg text-danger-deep"><ShieldAlert className="h-5 w-5" aria-hidden /> Delete my account</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Permanently removes your profile, settings, uploads and personal data. Your partner is unlinked. If you created your couple space, its shared notes, photos and answers are deleted with it. This cannot be undone.
        </p>
        <Button className="mt-4" variant="dangerSoft" onClick={() => setDeleteOpen(true)}>Delete account…</Button>
      </Card>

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
