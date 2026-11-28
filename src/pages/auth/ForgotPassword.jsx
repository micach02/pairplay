import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, MailCheck } from 'lucide-react'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import { sendPasswordReset } from '@/services/auth/authService'
import { forgotSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function ForgotPassword() {
  useDocumentTitle('Forgot password')
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })

  const onSubmit = async ({ email }) => {
    setFormError('')
    try {
      await sendPasswordReset(email)
      setSent(true)
    } catch (e) {
      setFormError(friendlyError(e))
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-soft-gradient text-primary-700">
          <MailCheck className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="text-2xl">Check your email</h1>
        <p className="mt-2 text-sm text-ink-soft">If an account exists for that address, a password reset link is on its way.</p>
        <Button as={Link} to="/login" className="mt-6" full>
          Back to log in
        </Button>
      </div>
    )
  }

  return (
    <>
      <h1 className="text-2xl">Reset your password</h1>
      <p className="mt-1 text-sm text-ink-soft">Enter your email and we'll send you a reset link.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} error={errors.email?.message} {...register('email')} />
        {formError && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-deep">
            {formError}
          </p>
        )}
        <Button type="submit" full size="lg" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="font-bold text-primary-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </>
  )
}
