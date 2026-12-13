import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { useLeaveCircle } from '@/hooks/useCircle'
import { describeError } from '@/services/errors'
import type { CircleRole } from '@/types/database'

interface LeaveCircleProps {
  circleId: string
  circleName: string
  myRole: CircleRole
  memberCount: number
}

export function LeaveCircle({ circleId, circleName, myRole, memberCount }: LeaveCircleProps) {
  const [open, setOpen] = useState(false)
  const leave = useLeaveCircle()
  const isOwner = myRole === 'owner'
  const ownerBlocked = isOwner && memberCount > 1
  const deletes = isOwner && memberCount <= 1

  const close = () => {
    setOpen(false)
    leave.reset()
  }

  if (ownerBlocked) {
    return (
      <p className="text-sm text-silver">
        As the owner, you can leave {circleName} once you’re its only member. Remove the other members first.
      </p>
    )
  }

  return (
    <>
      <Button variant="ghost" icon={<LogOut className="size-4" aria-hidden="true" />} onClick={() => setOpen(true)}>
        {deletes ? 'Delete circle' : 'Leave circle'}
      </Button>
      <Dialog open={open} onClose={close} title={deletes ? `Delete ${circleName}?` : `Leave ${circleName}?`} tone="danger">
        <p className="text-silver">
          {deletes
            ? 'You’re the only member, so leaving deletes the circle, its invitations and its history. This can’t be undone.'
            : 'You’ll stop sharing your location with this circle and lose access to it. To come back you’ll need a new invitation.'}
        </p>
        {leave.isError && (
          <div className="mt-4">
            <Notice tone="error">{describeError(leave.error)}</Notice>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button variant="danger" loading={leave.isPending} onClick={() => leave.mutate(circleId, { onSuccess: close })}>
            {deletes ? 'Delete circle' : 'Leave circle'}
          </Button>
          <Button variant="ghost" onClick={close} disabled={leave.isPending}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </>
  )
}
