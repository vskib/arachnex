import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { confirmEmail, describeAuthError, resendCode } from '@/services/auth'

/** Supabase allows one email a minute to each address. */
const RESEND_WAIT_S = 60

interface ConfirmCodeProps {
  email: string
  /** A code was just sent, so the resend button starts on its countdown. */
  justSent: boolean
  onBack: () => void
}

/** Enter the emailed code. On success a session exists and GuestRoute moves on. */
export function ConfirmCode({ email, justSent, onBack }: ConfirmCodeProps) {
  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  const [busy, setBusy] = useState<'confirm' | 'resend' | null>(null)
  const [wait, setWait] = useState(justSent ? RESEND_WAIT_S : 0)

  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setResent(false)
    if (code.length < 6) {
      setFieldError('Enter the whole code from the email.')
      return
    }
    setBusy('confirm')
    try {
      await confirmEmail(email, code)
    } catch (err) {
      setError(describeAuthError(err as Error))
    } finally {
      setBusy(null)
    }
  }

  async function resend() {
    setError(null)
    setResent(false)
    setBusy('resend')
    try {
      await resendCode(email)
      setCode('')
      setResent(true)
      setWait(RESEND_WAIT_S)
    } catch (err) {
      setError(describeAuthError(err as Error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <h1 className="text-5xl">Enter your code</h1>
      <p className="mt-2 text-silver">
        {justSent || resent ? 'We emailed a code to ' : 'Use the newest code we emailed to '}
        <span className="break-words text-white">{email}</span>. It can take a minute, and may land in spam.
      </p>

      <form onSubmit={submit} noValidate className="mt-8 flex flex-col gap-4">
        {error && <Notice tone="error">{error}</Notice>}
        {resent && <Notice tone="success">New code sent. Older codes no longer work.</Notice>}
        <TextField
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          error={fieldError}
          onChange={(e) => {
            // Pasted codes may carry spaces. Supabase codes have 6 to 10 digits.
            setCode(e.target.value.replace(/\D/g, '').slice(0, 10))
            setFieldError(undefined)
          }}
          className="code-field"
        />
        <Button type="submit" loading={busy === 'confirm'} disabled={busy === 'resend'} fullWidth className="mt-2">
          Confirm email
        </Button>
        <Button
          variant="secondary"
          onClick={resend}
          loading={busy === 'resend'}
          disabled={wait > 0 || busy === 'confirm'}
          fullWidth
        >
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </Button>
      </form>

      <button
        type="button"
        onClick={onBack}
        className="mt-4 inline-flex min-h-11 items-center text-sm text-cyan hover:underline"
      >
        Use a different email
      </button>
    </>
  )
}
