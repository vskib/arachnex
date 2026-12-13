import { useId, useState } from 'react'
import { Check, Copy, Link2, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useCreateInvitation, useInvitations, useRevokeInvitation } from '@/hooks/useCircle'
import { describeError } from '@/services/errors'
import { formatCode } from '@/services/invitation'
import type { CreatedInvitation, InvitationState } from '@/types/circle'
import { formatRelativeTime } from '@/utils/formatting'

const EXPIRY_OPTIONS = [
  { hours: 24, label: '1 day' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
]
const USES_OPTIONS = [
  { uses: 1, label: 'One person' },
  { uses: 5, label: 'Up to 5 people' },
  { uses: 10, label: 'Up to 10 people' },
]
const STATE_LABEL: Record<InvitationState, string> = {
  active: 'Open',
  expired: 'Expired',
  revoked: 'Cancelled',
  used: 'Used',
}

function formatExpiry(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'expired'
  const hours = Math.round(ms / 3_600_000)
  return hours < 48 ? `expires in ${Math.max(1, hours)} h` : `expires in ${Math.round(hours / 24)} days`
}

function CreatedInvite({ invite, circleName }: { invite: CreatedInvitation; circleName: string }) {
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const [copyError, setCopyError] = useState(false)
  const inputId = useId()
  const canShare = typeof navigator.share === 'function'
  const code = invite.code && formatCode(invite.code)

  async function copy(what: 'link' | 'code', text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setCopyError(false)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setCopyError(true)
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: `Join ${circleName} on ARACHNEX`,
        ...(code && { text: `Join ${circleName} on ARACHNEX. Open the link, or enter the code ${code} in the app.` }),
        url: invite.url,
      })
    } catch (err) {
      // AbortError = the user closed the share sheet; not a failure.
      if ((err as Error).name !== 'AbortError') setCopyError(true)
    }
  }

  const copyIcon = (what: 'link' | 'code') =>
    copied === what ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />

  return (
    <div className="mt-4 rounded-panel border border-cyan/40 bg-abyss p-3">
      {code && (
        <div className="mb-4 border-b border-line pb-4">
          <p className="text-sm font-medium">Invitation code</p>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <p className="select-all whitespace-nowrap text-2xl font-semibold tracking-widest text-white">{code}</p>
            <Button variant="secondary" onClick={() => copy('code', code)} icon={copyIcon('code')}>
              {copied === 'code' ? 'Copied' : 'Copy code'}
            </Button>
          </div>
        </div>
      )}
      <label htmlFor={inputId} className="text-sm font-medium">
        Invitation link
      </label>
      <input
        id={inputId}
        readOnly
        value={invite.url}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-1.5 w-full truncate rounded-ctl border border-line-strong bg-deep px-2.5 py-2 text-sm text-white focus:border-cyan focus:outline-none"
      />
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => copy('link', invite.url)} icon={copyIcon('link')}>
          {copied === 'link' ? 'Copied' : 'Copy link'}
        </Button>
        {canShare && (
          <Button variant="secondary" onClick={share} icon={<Share2 className="size-4" aria-hidden="true" />}>
            Share
          </Button>
        )}
      </div>
      <p className="mt-2.5 text-sm text-silver">
        {code
          ? 'Send either one. Save them now: for security they’re shown only once. This invitation '
          : 'Copy it now: for security this link is shown only once. It '}
        {formatExpiry(invite.expiresAt)} and works for{' '}
        {invite.maxUses === 1 ? 'one person' : `up to ${invite.maxUses} people`}.
      </p>
      {copyError && (
        <p className="mt-2 text-sm text-alert" role="alert">
          Couldn’t copy automatically. Select it above and copy it.
        </p>
      )}
    </div>
  )
}

export function InvitePanel({ circleId, circleName }: { circleId: string; circleName: string }) {
  const expiryId = useId()
  const usesId = useId()
  const [hours, setHours] = useState(168)
  const [maxUses, setMaxUses] = useState(1)
  const [created, setCreated] = useState<CreatedInvitation | null>(null)
  const create = useCreateInvitation()
  const invitations = useInvitations(circleId, true)
  const revoke = useRevokeInvitation(circleId)

  const open = invitations.data?.filter((i) => i.state === 'active') ?? []
  const closed = invitations.data?.filter((i) => i.state !== 'active').slice(0, 5) ?? []

  const selectCls =
    'mt-1.5 h-10 w-full rounded-ctl border border-line-strong bg-abyss px-2.5 text-sm text-white focus:border-cyan focus:outline-none'

  return (
    <section aria-labelledby="invite-heading" className="rounded-panel border border-line bg-deep p-4 sm:p-5">
      <h2 id="invite-heading" className="font-sans text-base font-semibold">
        Invite people
      </h2>
      <p className="mt-1 text-sm text-silver">Only people with the link or code can join. Joining doesn’t share their location.</p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={expiryId} className="text-sm font-medium">
            Expires after
          </label>
          <select id={expiryId} value={hours} onChange={(e) => setHours(Number(e.target.value))} className={selectCls}>
            {EXPIRY_OPTIONS.map((o) => (
              <option key={o.hours} value={o.hours}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={usesId} className="text-sm font-medium">
            Can be used by
          </label>
          <select id={usesId} value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))} className={selectCls}>
            {USES_OPTIONS.map((o) => (
              <option key={o.uses} value={o.uses}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Button
        className="mt-4"
        icon={<Link2 className="size-4" aria-hidden="true" />}
        loading={create.isPending}
        onClick={() => create.mutate({ circleId, hours, maxUses }, { onSuccess: setCreated })}
      >
        Create invitation
      </Button>
      {create.isError && (
        <div className="mt-3">
          <Notice tone="error">{describeError(create.error)}</Notice>
        </div>
      )}
      {created && <CreatedInvite key={created.id} invite={created} circleName={circleName} />}

      {(open.length > 0 || closed.length > 0) && (
        <div className="mt-6">
          <h3 className="font-sans text-sm font-semibold">Invitations you’ve created</h3>
          {revoke.isError && (
            <div className="mt-2">
              <Notice tone="error">{describeError(revoke.error)}</Notice>
            </div>
          )}
          <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
            {[...open, ...closed].map((inv) => (
              <li key={inv.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className={inv.state === 'active' ? 'text-white' : 'text-silver'}>
                    {STATE_LABEL[inv.state]} · {inv.uses}/{inv.maxUses} used
                  </p>
                  <p className="text-xs text-silver">
                    Created {formatRelativeTime(inv.createdAt)}
                    {inv.state === 'active' && ` · ${formatExpiry(inv.expiresAt)}`}
                  </p>
                </div>
                {inv.state === 'active' && (
                  <Button
                    variant="ghost"
                    className="min-h-9 px-3"
                    loading={revoke.isPending && revoke.variables === inv.id}
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(inv.id)}
                    aria-label="Cancel this invitation"
                  >
                    Cancel
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {invitations.isError && (
        <div className="mt-3">
          <Notice tone="error">{describeError(invitations.error)}</Notice>
        </div>
      )}
    </section>
  )
}
