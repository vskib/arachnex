import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { describeAuthError, signUp } from '@/services/auth'
import { registerSchema, type RegisterInput } from '@/utils/validation'

export default function Register() {
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    try {
      const { needsConfirmation } = await signUp(values)
      if (needsConfirmation) setSentTo(values.email)
      // Otherwise a session now exists and GuestRoute moves the user on.
    } catch (err) {
      setError(describeAuthError(err as Error))
    }
  })

  if (sentTo) {
    return (
      <>
        <MailCheck className="size-8 text-cyan" aria-hidden="true" />
        <h1 className="mt-4 text-3xl">Confirm your email</h1>
        <p className="mt-3 text-silver">
          We sent a confirmation link to <span className="text-white">{sentTo}</span>. Open it on this device, then
          sign in.
        </p>
        <Link
          to="/login"
          state={location.state}
          className="mt-8 inline-flex min-h-11 items-center text-sm text-cyan hover:underline"
        >
          Go to sign in
        </Link>
      </>
    )
  }

  return (
    <>
      <h1 className="text-5xl">Create your account</h1>
      <p className="mt-2 text-silver">You’ll join a circle when someone invites you, or start your own.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
        {error && <Notice tone="error">{error}</Notice>}
        <TextField
          label="Display name"
          autoComplete="name"
          hint="What your circle sees on the map."
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.username?.message}
          {...register('username')}
        />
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
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" loading={isSubmitting} fullWidth className="mt-2">
          Create account
        </Button>
      </form>

      <p className="mt-6 text-sm text-silver">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="text-cyan hover:underline">
          Sign in
        </Link>
      </p>
    </>
  )
}
