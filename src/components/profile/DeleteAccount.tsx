import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { describeError } from '@/services/errors'
import { deleteAccount } from '@/services/profile'

export function DeleteAccount({ userId, username }: { userId: string; username: string }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  // On success the session ends and the app moves to the sign-in page.
  const remove = useMutation({ mutationFn: () => deleteAccount(userId, typed) })
  const matches = typed.trim().toLowerCase() === username

  const close = () => {
    if (remove.isPending) return
    setOpen(false)
    setTyped('')
    remove.reset()
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (matches) remove.mutate()
  }

  return (
    <section aria-labelledby="delete-heading" className="mt-10 border-t border-line pt-6">
      <h2 id="delete-heading" className="text-xl">
        Delete account
      </h2>
      <p className="mt-1 text-sm text-silver">Removes your profile, location, check-ins and alerts for good.</p>
      <Button variant="ghost" className="mt-3 -ml-4 text-alert" onClick={() => setOpen(true)}>
        Delete my account
      </Button>
      <Dialog open={open} onClose={close} title="Delete your account?" tone="danger">
        <p className="text-silver">
          This can’t be undone. Circles you own pass to an admin, or to whoever has been there longest. A circle with no
          one else in it is deleted.
        </p>
        <form onSubmit={onSubmit} className="mt-4">
          <TextField
            label={`Type your username (${username}) to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
          />
          {remove.isError && (
            <div className="mt-4">
              <Notice tone="error">Your account was not deleted. {describeError(remove.error)}</Notice>
            </div>
          )}
          <div className="mt-5 flex gap-2">
            <Button type="submit" variant="danger" disabled={!matches} loading={remove.isPending}>
              Delete account
            </Button>
            <Button variant="ghost" onClick={close} disabled={remove.isPending}>
              Keep my account
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  )
}
