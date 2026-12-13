import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import type { RedirectState } from '@/routes/ProtectedRoute'
import { describeAuthError } from '@/services/auth'
import { isRejected } from '@/services/errors'
import { changePassword, openRecoveryLink, parseRecoveryLink } from '@/services/passwordReset'
import { newPasswordSchema, type NewPasswordInput } from '@/utils/validation'

/**
 * Where the emailed link lands. The link is only used when the form is sent,
 * so a mail scanner that opens it first doesn't use it up, and opening it
 * doesn't disturb whoever is signed in on this device.
 */
export default function ResetPassword() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [link, setLink] = useState(() => parseRecoveryLink(window.location.hash))
  const [opened, setOpened] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordInput>({ resolver: zodResolver(newPasswordSchema) })

  // Don't leave the token in the address bar or history.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])

  const onSubmit = handleSubmit(async ({ password }) => {
    if (!link || link.kind === 'expired') return
    setError(null)
    if (!opened) {
      try {
        await openRecoveryLink(link)
        setOpened(true) // it works once; a refused password can still be retried
      } catch (err) {
        if (isRejected(err)) setLink({ kind: 'expired' })
        else setError(describeAuthError(err as Error))
        return
      }
    }
    try {
      await changePassword(password)
      setDone(true)
    } catch (err) {
      setError(describeAuthError(err as Error))
    }
  })

  if (done) {
    return (
      <>
        <h1 className="text-5xl">Password changed</h1>
        <p className="mt-2 text-silver">You’re signed in. Use the new password from now on.</p>
        <Button fullWidth className="mt-8" onClick={() => navigate('/', { replace: true })}>
          Open ARACHNEX
        </Button>
      </>
    )
  }

  if (!link || link.kind === 'expired') {
    return (
      <>
        <h1 className="text-5xl">This link doesn’t work</h1>
        <p className="mt-2 text-silver">It may have expired or already been used. Ask for a new one.</p>
        <Link
          to="/forgot-password"
          state={user ? ({ addingFrom: user.id } satisfies RedirectState) : null}
          className="mt-6 inline-flex min-h-11 items-center text-cyan hover:underline"
        >
          Send a new link
        </Link>
      </>
    )
  }

  return (
    <>
      <h1 className="text-5xl">Choose a new password</h1>
      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
        {error && <Notice tone="error">{error}</Notice>}
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" loading={isSubmitting} fullWidth className="mt-2">
          Change password
        </Button>
      </form>
    </>
  )
}
