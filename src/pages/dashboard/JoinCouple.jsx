import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { HeartHandshake } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Logo from '@/components/common/Logo'
import { PageLoader } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { previewInvitation } from '@/services/couples/coupleService'
import { normalizeCode } from '@/utils/codes'
import { friendlyError } from '@/utils/errors'

/** Landing page for /join/:code: shows who invited you and asks you to confirm. */
export default function JoinCouple() {
  const { code } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { accept, status, loading: coupleLoading } = useCouple()
  useDocumentTitle('Join your partner')
  const [busy, setBusy] = useState(false)
  const [acceptError, setAcceptError] = useState('')
  const clean = normalizeCode(code)
  const preview = useAsync(() => previewInvitation(clean), [clean], { enabled: !coupleLoading && status === 'not_connected' })

  const confirm = async () => {
    setBusy(true)
    setAcceptError('')
    try {
      await accept(clean)
      toast.success('You are connected! 💞')
      navigate('/dashboard', { replace: true })
    } catch (e) {
      setAcceptError(friendlyError(e, e.message))
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
      <Logo className="mb-6" />
      <div className="w-full max-w-md rounded-4xl border border-primary-100 bg-white p-8 text-center shadow-card">
        {coupleLoading || (status === 'not_connected' && preview.loading) ? (
          <PageLoader label="Checking invitation…" />
        ) : status !== 'not_connected' ? (
          <>
            <div className="text-5xl" aria-hidden>🔗</div>
            <h1 className="mt-3 text-2xl">You already have a couple space</h1>
            <p className="mt-2 text-sm text-ink-soft">An account can belong to only one couple at a time. Unlink first if you'd like to join a different one.</p>
            <Button as={Link} to="/pair" className="mt-6" full>
              Go to my couple space
            </Button>
          </>
        ) : preview.error || !preview.data ? (
          <>
            <div className="text-5xl" aria-hidden>🔒</div>
            <h1 className="mt-3 text-2xl">This invitation can't be used</h1>
            <p className="mt-2 text-sm text-ink-soft" role="alert">{friendlyError(preview.error, preview.error?.message)}</p>
            <Button as={Link} to="/pair" className="mt-6" full>
              Back to couple space
            </Button>
          </>
        ) : (
          <>
            <Avatar name={preview.data.inviter_name} src={preview.data.inviter_avatar} size="xl" className="mx-auto" />
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-primary-600">
              <HeartHandshake className="h-4 w-4" aria-hidden /> Invitation
            </p>
            <h1 className="mt-1 text-2xl">{preview.data.inviter_name} invited you</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Join <strong className="text-ink">{preview.data.couple_name}</strong> to play games, share notes and keep your memories together. Only the two of you will see what's inside.
            </p>
            {acceptError && (
              <p role="alert" className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-deep">{acceptError}</p>
            )}
            <Button className="mt-6" size="lg" variant="love" full loading={busy} onClick={confirm}>
              Confirm & connect 💞
            </Button>
            <Button as={Link} to="/dashboard" variant="ghost" full className="mt-2">
              Not now
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
