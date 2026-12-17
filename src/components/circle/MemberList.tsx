import { useState, type ReactNode } from 'react'
import { CARD, GROUP_TITLE } from '@/components/ui/grouped'
import { UserMinus } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { useRemoveMember } from '@/hooks/useCircle'
import { describeError } from '@/services/errors'
import type { CircleMember } from '@/types/circle'
import type { CircleRole } from '@/types/database'
import { canRemoveMember } from '@/utils/permissions'
import { formatRelativeTime } from '@/utils/formatting'
import { MemberActions } from './MemberActions'
import { SharingBadge } from './SharingBadge'

const ROLE_LABEL: Record<CircleRole, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' }

interface MemberListProps {
  circleId: string
  circleName: string
  members: CircleMember[]
  myUserId: string
  myRole: CircleRole
  /** Members whose location is live right now. */
  liveIds?: ReadonlySet<string>
  /** Last row of the card, e.g. Invite someone. */
  children?: ReactNode
}

export function MemberList({ circleId, circleName, members, myUserId, myRole, liveIds, children }: MemberListProps) {
  const [toRemove, setToRemove] = useState<CircleMember | null>(null)
  const remove = useRemoveMember()

  const close = () => {
    setToRemove(null)
    remove.reset()
  }

  return (
    <section aria-labelledby="members-heading" className="mt-5">
      <div className="flex items-baseline justify-between">
        <h2 id="members-heading" className={GROUP_TITLE}>
          People
        </h2>
        <span className="text-sm text-silver">{members.length}</span>
      </div>

      <div className={`mt-2 ${CARD}`}>
      <ul className="divide-y divide-line">
        {members.map((m) => {
          const isMe = m.userId === myUserId
          return (
            <li key={m.userId} className="flex items-center gap-3 px-3.5 py-2.5">
              <Avatar name={m.displayName} url={m.avatarUrl} frame={m.avatarFrame} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-white">
                  {m.displayName}
                  {isMe && <span className="text-silver"> (you)</span>}
                </p>
                <p className="truncate text-sm text-silver">
                  {m.username && `@${m.username} · `}
                  {ROLE_LABEL[m.role]}
                </p>
              </div>
              <div className="flex flex-col items-end gap-0.5 text-right">
                <SharingBadge mode={m.sharing} live={liveIds?.has(m.userId)} />
                {m.sharingChangedAt && (
                  <span className="text-xs text-silver/80">
                    {m.sharing === 'on' ? 'since' : 'paused'} {formatRelativeTime(m.sharingChangedAt)}
                  </span>
                )}
              </div>
              {!isMe && myRole === 'owner' && m.role !== 'owner' ? (
                <MemberActions circleId={circleId} circleName={circleName} member={m} onRemove={() => setToRemove(m)} />
              ) : !isMe && canRemoveMember(myRole, m.role) && (
                <button
                  type="button"
                  onClick={() => setToRemove(m)}
                  aria-label={`Remove ${m.displayName} from ${circleName}`}
                  className="-mr-1 rounded-ctl p-2.5 text-silver hover:bg-panel hover:text-alert"
                >
                  <UserMinus className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {children}
      </div>

      <Dialog open={toRemove !== null} onClose={close} title={`Remove ${toRemove?.displayName ?? ''}?`} tone="danger">
        <p className="text-silver">
          They’ll leave {circleName} right away, stop sharing their location with it, and lose access to it. Any
          invitations they created are cancelled. You can invite them again later.
        </p>
        {remove.isError && (
          <div className="mt-4">
            <Notice tone="error">{describeError(remove.error)}</Notice>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() =>
              toRemove && remove.mutate({ circleId, userId: toRemove.userId }, { onSuccess: () => setToRemove(null) })
            }
          >
            Remove from circle
          </Button>
          <Button variant="ghost" onClick={close} disabled={remove.isPending}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
