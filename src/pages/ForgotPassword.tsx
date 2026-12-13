import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { describeAuthError } from '@/services/auth'
import { sendPasswordReset } from '@/services/passwordReset'
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/utils/validation'

export default function ForgotPassword() {
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null)
    try {
      await sendPasswordReset(email)
      setSentTo(email)
    } catch (err) {
      setError(describeAuthError(err as Error))
    }
  })

  return (
    <>
      <h1 className="text-5xl">{sentTo ? 'Check your email' : 'Forgot your password?'}</h1>
      {sentTo ? (
        // Doesn't say whether the account exists: that would let anyone check.
        <p className="mt-2 text-silver">
          If <span className="break-words text-white">{sentTo}</span> has an account, we’ve sent it a link. Open the link
          and choose a new password. It can take a minute, and may land in spam.
        </p>
      ) : (
        <>
          <p className="mt-2 text-silver">Enter your email and we’ll send you a link to choose a new one.</p>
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
            <Button type="submit" loading={isSubmitting} fullWidth className="mt-2">
              Send link
            </Button>
          </form>
        </>
      )}
      <div className="mt-6 flex flex-col items-start text-sm">
        {sentTo && (
          <button
            type="button"
            onClick={() => setSentTo(null)}
            className="inline-flex min-h-11 items-center text-cyan hover:underline"
          >
            Send it again
          </button>
        )}
        <Link to="/login" state={location.state} className="inline-flex min-h-11 items-center text-cyan hover:underline">
          Back to sign in
        </Link>
      </div>
    </>
  )
}
