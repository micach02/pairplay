import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock } from 'lucide-react'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import { PageLoader } from '@/components/common/Display'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { updatePassword } from '@/services/auth/authService'
import { resetSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { useDocumentTitle } from '@/hooks/useMisc'

/** Reached from the emailed link: Supabase signs the user in with a recovery session. */
export default function ResetPassword() {
  useDocumentTitle('Choose a new password')
  const { session, loading, clearRecovery } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [formError, setFormError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } })

  if (loading) return <PageLoader />
  if (!session) {
    return (
      <div className="text-center">
        <h1 className="text-2xl">Link expired</h1>
        <p className="mt-2 text-sm text-ink-soft">This reset link is invalid or has expired. Request a new one.</p>
        <Button as={Link} to="/forgot-password" className="mt-6" full>
          Request a new link
        </Button>
      </div>
    )
  }

  const onSubmit = async ({ password }) => {
    setFormError('')
    try {
      await updatePassword(password)
      clearRecovery()
      toast.success('Password updated. You are all set!')
      navigate('/dashboard', { replace: true })
    } catch (e) {
      setFormError(friendlyError(e))
    }
  }

  return (
    <>
      <h1 className="text-2xl">Choose a new password</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
        <Input label="New password" type="password" autoComplete="new-password" icon={Lock} hint="8+ characters with a letter and a number" error={errors.password?.message} {...register('password')} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" icon={Lock} error={errors.confirm?.message} {...register('confirm')} />
        {formError && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-deep">
            {formError}
          </p>
        )}
        <Button type="submit" full size="lg" loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </>
  )
}
