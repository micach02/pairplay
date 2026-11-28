import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail } from 'lucide-react'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import GoogleButton, { OrDivider } from '@/components/forms/GoogleButton'
import { signIn } from '@/services/auth/authService'
import { loginSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function Login() {
  useDocumentTitle('Log in')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [formError, setFormError] = useState('')
  const next = params.get('next')
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  const onSubmit = async (values) => {
    setFormError('')
    try {
      await signIn(values)
      navigate(safeNext, { replace: true })
    } catch (e) {
      setFormError(friendlyError(e))
    }
  }

  return (
    <>
      <h1 className="text-2xl">Welcome back 💜</h1>
      <p className="mt-1 text-sm text-ink-soft">Log in to keep playing with your partner.</p>

      <div className="mt-6">
        <GoogleButton next={safeNext} />
        <OrDivider />
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input label="Email" type="email" autoComplete="email" inputMode="email" icon={Mail} error={errors.email?.message} {...register('email')} />
          <Input label="Password" type="password" autoComplete="current-password" icon={Lock} error={errors.password?.message} {...register('password')} />
          {formError && (
            <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-deep">
              {formError}
            </p>
          )}
          <div className="text-right">
            <Link to="/forgot-password" className="text-sm font-bold text-primary-700 hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" full size="lg" loading={isSubmitting}>
            Log in
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-ink-soft">
        New here?{' '}
        <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-primary-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  )
}
