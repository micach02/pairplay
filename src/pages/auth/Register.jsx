import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail, MailCheck, User } from 'lucide-react'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import GoogleButton, { OrDivider } from '@/components/forms/GoogleButton'
import { resendVerification, signUp } from '@/services/auth/authService'
import { registerSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function Register() {
  useDocumentTitle('Create account')
  const [params] = useSearchParams()
  const toast = useToast()
  const [formError, setFormError] = useState('')
  const [sentTo, setSentTo] = useState(null)
  const [resending, setResending] = useState(false)
  const next = params.get('next')
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', email: '', password: '', confirm: '', agree: false },
  })

  const onSubmit = async (v) => {
    setFormError('')
    try {
      const res = await signUp({ email: v.email, password: v.password, displayName: v.displayName })
      if (res.needsVerification) setSentTo(v.email)
      // otherwise a session exists and <GuestOnly> redirects into the app
    } catch (e) {
      setFormError(friendlyError(e))
    }
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-soft-gradient text-primary-700">
          <MailCheck className="h-8 w-8" aria-hidden />
        </span>
        <h1 className="text-2xl">Check your inbox</h1>
        <p className="mt-2 text-sm text-ink-soft">
          We sent a verification link to <strong className="text-ink">{sentTo}</strong>. Open it to finish creating your account.
        </p>
        <Button
          variant="secondary"
          className="mt-6"
          full
          loading={resending}
          onClick={async () => {
            setResending(true)
            try {
              await resendVerification(sentTo)
              toast.success('Verification email sent again.')
            } catch (e) {
              toast.error(friendlyError(e))
            } finally {
              setResending(false)
            }
          }}
        >
          Resend email
        </Button>
        <Button as={Link} to="/login" variant="ghost" full className="mt-2">
          Back to log in
        </Button>
      </div>
    )
  }

  return (
    <>
      <h1 className="text-2xl">Create your account</h1>
      <p className="mt-1 text-sm text-ink-soft">It's free. Pair up with your partner in a minute.</p>

      <div className="mt-6">
        <GoogleButton next={safeNext} label="Sign up with Google" />
        <OrDivider />
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input label="Your name" autoComplete="name" icon={User} error={errors.displayName?.message} {...register('displayName')} />
          <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} error={errors.email?.message} {...register('email')} />
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            icon={Lock}
            hint="8+ characters with a letter and a number"
            error={errors.password?.message}
            {...register('password')}
          />
          <Input label="Confirm password" type="password" autoComplete="new-password" icon={Lock} error={errors.confirm?.message} {...register('confirm')} />

          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 h-5 w-5 rounded border-primary-300 text-primary-600 focus:ring-primary-300" {...register('agree')} />
              <span className="text-ink-soft">
                I agree to the{' '}
                <Link to="/terms" target="_blank" className="font-bold text-primary-700 underline">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" target="_blank" className="font-bold text-primary-700 underline">
                  Privacy Policy
                </Link>
                , and confirm I am 18 or older.
              </span>
            </label>
            {errors.agree && (
              <p role="alert" className="mt-1.5 text-xs font-semibold text-danger-deep">
                {errors.agree.message}
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-deep">
              {formError}
            </p>
          )}
          <Button type="submit" variant="love" full size="lg" loading={isSubmitting}>
            Create account
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have an account?{' '}
        <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-primary-700 hover:underline">
          Log in
        </Link>
      </p>
    </>
  )
}
