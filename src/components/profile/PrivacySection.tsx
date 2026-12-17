import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MapPinOff } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { setSharing } from '@/services/circle'
import { describeError } from '@/services/errors'
import type { SharingMode } from '@/types/database'

/** What is stored and who sees it, plus one switch to stop everything. */
export function PrivacySection({ sharing }: { sharing: Record<string, SharingMode> }) {
  const qc = useQueryClient()
  const active = Object.entries(sharing).filter(([, mode]) => mode !== 'off')
  const stopAll = useMutation({
    mutationFn: async () => {
      // Attempt every circle even if one fails, then report the failure.
      const results = await Promise.allSettled(active.map(([circleId]) => setSharing(circleId, 'off')))
      const failed = results.find((r) => r.status === 'rejected')
      if (failed) throw failed.reason
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['my-sharing'] }),
        qc.invalidateQueries({ queryKey: ['circle-members'] }),
        qc.invalidateQueries({ queryKey: ['circle-locations'] }),
      ]),
  })

  return (
    <section aria-labelledby="privacy-heading" className="mt-10">
      <h2 id="privacy-heading" className="text-xl">
        Privacy
      </h2>
      <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm text-silver">
        <li>Only your latest location is kept. There’s no location history.</li>
        <li>It’s hidden 24 hours after your last update, and erased when you stop sharing.</li>
        <li>If you let a circle know when you arrive at its places, only your latest arrival or departure is kept, by the same rules.</li>
        <li>Only people in your circles can see your name, username and photo in ARACHNEX.</li>
        <li>A photo’s web address is long and random, but anyone given that address can open it.</li>
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-5 text-sm">
        <Link to="/privacy" className="inline-flex min-h-11 items-center text-cyan hover:underline">
          Privacy policy
        </Link>
        <Link to="/terms" className="inline-flex min-h-11 items-center text-cyan hover:underline">
          User agreement
        </Link>
      </p>
      {stopAll.isError && (
        <div className="mt-4">
          <Notice tone="error">Sharing may still be on in some circles. {describeError(stopAll.error)}</Notice>
        </div>
      )}
      <Button
        variant="secondary"
        className="mt-4"
        icon={<MapPinOff className="size-4" aria-hidden="true" />}
        loading={stopAll.isPending}
        disabled={active.length === 0}
        onClick={() => stopAll.mutate()}
      >
        {active.length === 0 ? 'Not sharing with any circle' : 'Stop sharing with every circle'}
      </Button>
    </section>
  )
}
