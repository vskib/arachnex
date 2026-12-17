import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { describeError } from '@/services/errors'

interface PinDialogProps {
  /** What the button does, e.g. "Let go". */
  action: string
  onSubmit: (pin: string) => Promise<unknown>
  onClose: () => void
}

/** Asks for the safety thread PIN, and stays open until it's right or dismissed. */
export function PinDialog({ action, onSubmit, onClose }: PinDialogProps) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    onSubmit(pin)
      .then(onClose, (err: unknown) => {
        setError(err)
        setPin('')
      })
      .finally(() => setBusy(false))
  }

  return (
    <Dialog open onClose={onClose} title="Enter your PIN">
      <form onSubmit={submit}>
        <p className="text-sm text-silver">Before this thread changes, we need to know it’s really you.</p>
        <label className="mt-4 block text-sm">
          Your PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            className="mt-1.5 min-h-12 w-full rounded-ctl border border-line-strong bg-abyss px-3 text-center text-2xl tracking-[0.5em] text-white focus:border-cyan focus:outline-none"
          />
        </label>
        {error !== null && (
          <div className="mt-3">
            <Notice tone="error">{describeError(error)}</Notice>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" loading={busy} disabled={pin.length < 4}>
            {action}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
        </div>
        <p className="mt-4 text-xs text-silver">Forgot it? Once your thread is late, whoever checks on you can confirm you’re safe.</p>
      </form>
    </Dialog>
  )
}
