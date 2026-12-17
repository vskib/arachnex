import { SkeletonForm } from '@/components/ui/Skeleton'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { MailPlus, ShieldCheck } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { JoinCodeForm } from '@/components/circle/JoinCodeForm'
import { useAcceptInvitation } from '@/hooks/useCircle'
import { describeError, errorCode } from '@/services/errors'
import {
  CODE_PATTERN,
  clearPendingInvite,
  formatCode,
  parseTokenFromHash,
  previewInvitation,
  readPendingInvite,
  savePendingInvite,
} from '@/services/invitation'
import type { CirclePageState } from './Circle'

/**
 * Reads the link's token (or a code) from the URL fragment once, keeps it in memory (and in
 * pending storage for the sign-up detour), and removes it from the
 * address bar so it isn't left in history or shown on screen.
 */
function useInvitationToken(): [string | null, (code: string) => void] {
  const [token, setToken] = useState<string | null>(() => {
    const fromHash = parseTokenFromHash(window.location.hash)
    if (fromHash) {
      savePendingInvite(fromHash)
      return fromHash
    }
    return readPendingInvite()
  })
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname)
    }
  }, [])
  const enterCode = (code: string) => {
    savePendingInvite(code)
    setToken(code)
  }
  return [token, enterCode]
}

const FINAL_ERRORS = new Set(['AX404', 'AX410', 'AX411', 'AX412'])

export default function AcceptInvitation() {
  const navigate = useNavigate()
  const [token, enterCode] = useInvitationToken()
  const accept = useAcceptInvitation()

  const preview = useQuery({
    queryKey: ['invitation-preview', token],
    queryFn: () => previewInvitation(token!),
    enabled: Boolean(token),
    retry: false,
    staleTime: 0,
    // Asking again about a wrong code would use up the few wrong guesses allowed.
    refetchOnWindowFocus: (q) => errorCode(q.state.error) !== 'AX404',
    refetchOnReconnect: (q) => errorCode(q.state.error) !== 'AX404',
  })

  // A link that is invalid for good shouldn't linger in pending storage.
  useEffect(() => {
    if (preview.isError && FINAL_ERRORS.has(errorCode(preview.error) ?? '')) clearPendingInvite()
  }, [preview.isError, preview.error])

  const goToCircle = (joinedName?: string) => {
    clearPendingInvite()
    navigate('/circle', { replace: true, state: (joinedName ? { joined: joinedName } : null) satisfies CirclePageState | null })
  }

  const decline = () => {
    clearPendingInvite()
    navigate('/', { replace: true })
  }

  return (
    <div className="mx-auto max-w-md px-5 py-12 md:py-20">
      <span className="inline-flex size-12 items-center justify-center rounded-full border border-line-strong text-cyan">
        <MailPlus className="size-5" aria-hidden="true" />
      </span>

      {!token && (
        <>
          <h1 className="mt-5 text-3xl">Join a circle</h1>
          <p className="mt-2 text-silver">Enter the code you were sent, or open the invitation link on this device.</p>
          <div className="mt-8">
            <JoinCodeForm onCode={enterCode} />
          </div>
        </>
      )}

      {token && preview.isLoading && <SkeletonForm label="Checking your invitation" className="mt-5" />}

      {token && preview.isError && (
        <>
          <h1 className="mt-5 text-3xl">Can’t use this invitation</h1>
          <div className="mt-4">
            <Notice tone="error">
              {CODE_PATTERN.test(token) && errorCode(preview.error) === 'AX404'
                ? `No invitation matches ${formatCode(token)}. Check the code and try again.`
                : describeError(preview.error)}
            </Notice>
          </div>
          <div className="mt-8">
            <JoinCodeForm onCode={enterCode} />
          </div>
          <Button variant="ghost" className="mt-4" onClick={decline}>
            Go to ARACHNEX
          </Button>
        </>
      )}

      {preview.data?.alreadyMember && (
        <>
          <h1 className="mt-5 text-3xl">You’re already in {preview.data.circleName}</h1>
          <Button className="mt-6" onClick={() => goToCircle()}>
            Open {preview.data.circleName}
          </Button>
        </>
      )}

      {preview.data && !preview.data.alreadyMember && (
        <>
          <h1 className="mt-5 text-3xl">Join {preview.data.circleName}</h1>
          <p className="mt-2 text-silver">
            <span className="text-white">{preview.data.inviterDisplayName}</span>
            {preview.data.inviterUsername && ` (@${preview.data.inviterUsername})`} invited you.{' '}
            {preview.data.memberCount === 1 ? '1 person is' : `${preview.data.memberCount} people are`} in this circle.
          </p>

          <div className="mt-6 flex gap-3 rounded-panel border border-line bg-deep p-4 text-sm text-silver">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cyan" aria-hidden="true" />
            <p>
              Joining doesn’t share your location. After you join, you choose whether to share with this circle, and you
              can pause or stop at any time.
            </p>
          </div>

          {accept.isError && (
            <div className="mt-4">
              <Notice tone="error">{describeError(accept.error)}</Notice>
            </div>
          )}

          <div className="mt-6 flex gap-2">
            <Button
              loading={accept.isPending}
              onClick={() =>
                accept.mutate(token!, {
                  onSuccess: ({ alreadyMember }) => goToCircle(alreadyMember ? undefined : preview.data?.circleName),
                })
              }
            >
              Join circle
            </Button>
            <Button variant="ghost" onClick={decline} disabled={accept.isPending}>
              Decline
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
