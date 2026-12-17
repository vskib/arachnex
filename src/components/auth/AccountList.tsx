import { useState } from 'react'
import { X } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { listAccounts, removeAccount, switchAccount } from '@/services/accounts'
import { describeAuthError } from '@/services/auth'

/** Other accounts saved on this device. Shows nothing when there are none. */
export function AccountList({ action }: { action: 'Switch' | 'Continue' }) {
  const { user } = useAuth()
  const [accounts, setAccounts] = useState(listAccounts)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const others = accounts.filter((a) => a.userId !== user?.id)

  async function switchTo(userId: string) {
    setBusy(userId)
    setError(null)
    try {
      await switchAccount(userId) // the routes move on once the session changes
    } catch (err) {
      setError(describeAuthError(err as Error))
      setAccounts(listAccounts())
    } finally {
      setBusy(null)
    }
  }

  function remove(userId: string) {
    // Gone from this device at once; ending it on the server is best effort.
    void removeAccount(userId).catch(() => {})
    setAccounts(listAccounts())
  }

  if (others.length === 0 && !error) return null
  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="error">{error}</Notice>}
      {others.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {others.map((a) => (
            <li key={a.userId} className="flex items-center gap-2 py-2.5">
              <span className="min-w-0 flex-1 truncate text-white">{a.email}</span>
              <Button
                variant="secondary"
                loading={busy === a.userId}
                disabled={busy !== null}
                onClick={() => switchTo(a.userId)}
                aria-label={`${action} ${action === 'Switch' ? 'to' : 'as'} ${a.email}`}
              >
                {action}
              </Button>
              <button
                type="button"
                onClick={() => remove(a.userId)}
                disabled={busy !== null}
                aria-label={`Remove ${a.email} from this device`}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-ctl text-silver hover:bg-panel hover:text-white"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
