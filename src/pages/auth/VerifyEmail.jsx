import { useState } from 'react'
import { MailCheck } from 'lucide-react'
import Button from '@/components/common/Button'
import Logo from '@/components/common/Logo'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { resendVerification } from '@/services/auth/authService'
import { friendlyError } from '@/utils/errors'

/** Shown instead of the app while the account's email is still unverified. */
export default function VerifyEmail() {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4">
      <Logo className="mb-6" />
      <div className="w-full max-w-md rounded-4xl border border-primary-100 bg-white p-8 text-center shadow-card">
        <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-soft-gradient text-primary-700">
          <MailCheck className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="text-2xl">Verify your email</h1>
        <p className="mt-2 text-sm text-ink-soft">
          We sent a link to <strong className="text-ink">{user?.email}</strong>. Open it, then come back and refresh this page.
        </p>
        <div className="mt-6 space-y-2">
          <Button full onClick={() => window.location.reload()}>
            I've verified, continue
          </Button>
          <Button
            full
            variant="secondary"
            loading={loading}
            onClick={async () => {
              setLoading(true)
              try {
                await resendVerification(user.email)
                toast.success('Verification email sent.')
              } catch (e) {
                toast.error(friendlyError(e))
              } finally {
                setLoading(false)
              }
            }}
          >
            Resend email
          </Button>
          <Button full variant="ghost" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  )
}
