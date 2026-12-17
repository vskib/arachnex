import { useState } from 'react'
import { Crown, Ellipsis, ShieldMinus, ShieldPlus, UserMinus } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { CARD, ROW } from '@/components/ui/grouped'
import { useSetMemberRole, useTransferOwnership } from '@/hooks/useCircle'
import { describeError } from '@/services/errors'
import type { CircleMember } from '@/types/circle'

type Step = 'closed' | 'menu' | 'promote' | 'demote' | 'transfer'

interface MemberActionsProps {
  circleId: string
  circleName: string
  member: CircleMember
  /** Removing has its own confirmation, shared with admins. */
  onRemove: () => void
}

/** What the owner can do about one person in the circle. */
export function MemberActions({ circleId, circleName, member, onRemove }: MemberActionsProps) {
  const [step, setStep] = useState<Step>('closed')
  const setRole = useSetMemberRole()
  const transfer = useTransferOwnership()
  const name = member.displayName
  const { userId } = member

  const close = () => {
    setStep('closed')
    setRole.reset()
    transfer.reset()
  }
  const done = { onSuccess: close }

  const confirm =
    step === 'promote'
      ? {
          title: `Make ${name} an admin?`,
          body: `Admins can invite people to ${circleName}, remove members and rename the circle.`,
          action: `Make ${name} an admin`,
          run: () => setRole.mutate({ circleId, userId, role: 'admin' }, done),
        }
      : step === 'demote'
        ? {
            title: `Remove ${name} as admin?`,
            body: `They’ll stay in ${circleName} as a member. Any invite links they made will be cancelled.`,
            action: `Make ${name} a member`,
            run: () => setRole.mutate({ circleId, userId, role: 'member' }, done),
          }
        : step === 'transfer'
          ? {
              title: `Make ${name} the owner?`,
              body: `${name} will own ${circleName} and you’ll become an admin. Only they can give it back.`,
              action: `Make ${name} the owner`,
              run: () => transfer.mutate({ circleId, userId }, done),
            }
          : null

  const pending = setRole.isPending || transfer.isPending
  const error = setRole.error ?? transfer.error

  return (
    <>
      <button
        type="button"
        onClick={() => setStep('menu')}
        aria-label={`Manage ${name}`}
        aria-haspopup="dialog"
        className="-mr-1 rounded-ctl p-2.5 text-silver hover:bg-panel hover:text-white"
      >
        <Ellipsis className="size-5" aria-hidden="true" />
      </button>

      <Dialog open={step === 'menu'} onClose={close} title={name}>
        <div className={`mt-4 ${CARD}`}>
          {member.role === 'admin' ? (
            <button type="button" className={ROW} onClick={() => setStep('demote')}>
              <ShieldMinus className="size-5 text-silver" aria-hidden="true" />
              Remove admin
            </button>
          ) : (
            <button type="button" className={ROW} onClick={() => setStep('promote')}>
              <ShieldPlus className="size-5 text-silver" aria-hidden="true" />
              Make admin
            </button>
          )}
          <button type="button" className={ROW} onClick={() => setStep('transfer')}>
            <Crown className="size-5 text-silver" aria-hidden="true" />
            Make owner
          </button>
          <button
            type="button"
            className={`${ROW} !text-alert`}
            onClick={() => {
              close()
              onRemove()
            }}
          >
            <UserMinus className="size-5" aria-hidden="true" />
            Remove
          </button>
        </div>
      </Dialog>

      <Dialog
        open={confirm !== null}
        onClose={() => !pending && close()}
        title={confirm?.title ?? ''}
        tone={step === 'transfer' ? 'danger' : 'default'}
      >
        {confirm && (
          <>
            <p className="text-silver">{confirm.body}</p>
            {error && (
              <div className="mt-4">
                <Notice tone="error">{describeError(error)}</Notice>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant={step === 'transfer' ? 'danger' : undefined} loading={pending} onClick={confirm.run}>
                {confirm.action}
              </Button>
              <Button variant="ghost" onClick={close} disabled={pending}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  )
}
