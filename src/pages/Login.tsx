import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AccountList } from '@/components/auth/AccountList'
import { ConfirmCode } from '@/components/auth/ConfirmCode'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import type { RedirectState } from '@/routes/ProtectedRoute'
import { describeAuthError, isEmailUnconfirmed, signIn } from '@/services/auth'
import { loginSchema, type LoginInput } from '@/utils/validation'

export default function Login() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const addingFrom = (location.state as RedirectState | null)?.addingFrom
  const [error, setError] = useState<string | null>(null)
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })

  // GuestRoute redirects as soon as the auth listener sees the new session.
  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    try {
      const userId = await signIn(values)
      // Added the account already in use: nothing changed for GuestRoute to see.
      if (userId === addingFrom) navigate('/', { replace: true })
    } catch (err) {
      if (isEmailUnconfirmed(err)) setUnconfirmed(values.email)
      else setError(describeAuthError(err as Error))
    }
  })

  if (unconfirmed) {
    return <ConfirmCode email={unconfirmed} justSent={false} onBack={() => setUnconfirmed(null)} />
  }

  return (
    <>
      <h1 className="text-5xl">{user ? 'Add an account' : 'Sign in'}</h1>
      <p className="mt-2 text-silver">
        {user ? `${user.email} stays signed in on this device, so you can switch back.` : 'Welcome back to your network.'}
      </p>

      {!user && (
        <div className="mt-6 empty:hidden">
          <AccountList action="Continue" />
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
        {error && <Notice tone="error">{error}</Notice>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Link
          to="/forgot-password"
          state={location.state}
          className="-my-2 inline-flex min-h-11 items-center self-start text-sm text-cyan hover:underline"
        >
          Forgot your password?
        </Link>
        <Button type="submit" loading={isSubmitting} fullWidth>
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-sm text-silver">
        New to ARACHNEX?{' '}
        <Link to="/register" state={location.state} className="text-cyan hover:underline">
          Create an account
        </Link>
      </p>
    </>
  )
}
