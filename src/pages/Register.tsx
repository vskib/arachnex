import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ConfirmCode } from '@/components/auth/ConfirmCode'
import { SignupChecklist } from '@/components/auth/SignupChecklist'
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
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { agree: false } })

  const values = useWatch({ control })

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

  if (sentTo) return <ConfirmCode email={sentTo} justSent onBack={() => setSentTo(null)} />

  return (
    <>
      <h1 className="text-5xl">Create your account</h1>
      <p className="mt-2 text-silver">You’ll join a circle when someone invites you, or start your own.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
        {error && <Notice tone="error">{error}</Notice>}
        <SignupChecklist values={values} />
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
          hint="3–24 lowercase letters, numbers or underscores."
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
        <div>
          <label className="flex items-start gap-3 text-sm text-silver">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-signal"
              aria-invalid={errors.agree ? true : undefined}
              aria-describedby={errors.agree ? 'agree-error' : undefined}
              {...register('agree')}
            />
            <span>
              I’m 18 or older, or my parent or guardian agrees for me. I accept the{' '}
              <Link to="/terms" target="_blank" className="text-cyan underline">
                user agreement
              </Link>{' '}
              and the{' '}
              <Link to="/privacy" target="_blank" className="text-cyan underline">
                privacy policy
              </Link>
              .
            </span>
          </label>
          {errors.agree && (
            <p id="agree-error" className="mt-1.5 text-sm text-alert">
              {errors.agree.message}
            </p>
          )}
        </div>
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
