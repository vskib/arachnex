import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { describeAuthError, signIn } from '@/services/auth'
import { loginSchema, type LoginInput } from '@/utils/validation'

export default function Login() {
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })

  // GuestRoute redirects as soon as the auth listener sees the new session.
  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    try {
      await signIn(values)
    } catch (err) {
      setError(describeAuthError(err as Error))
    }
  })

  return (
    <>
      <h1 className="text-5xl">Sign in</h1>
      <p className="mt-2 text-silver">Welcome back to your network.</p>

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
        <Button type="submit" loading={isSubmitting} fullWidth className="mt-2">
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
