import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toFrameId, type FrameId } from '@/components/ui/avatarFrames'
import { Notice } from '@/components/ui/Notice'
import { describeError } from '@/services/errors'
import { updateFrame } from '@/services/profile'
import type { ProfileRow } from '@/types/database'
import { FramePicker } from './FramePicker'

/** Saves as soon as a border is picked. */
export function BorderSection({ profile }: { profile: ProfileRow }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: (frame: FrameId) => updateFrame(profile.id, frame),
    // One after another, so quick changes of mind can't finish out of order.
    scope: { id: 'avatar-frame' },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['profile'] }),
        qc.invalidateQueries({ queryKey: ['circle-members'] }),
      ]),
  })
  const current = save.isPending ? save.variables : toFrameId(profile.avatar_frame)

  return (
    <section id="border" aria-labelledby="border-heading" className="scroll-mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="border-heading" className="text-xl">
          Your border
        </h2>
        <span className="text-sm text-cyan" aria-live="polite">
          {save.isSuccess ? 'Saved' : ''}
        </span>
      </div>
      <p className="mt-1 mb-4 text-sm text-silver">
        It goes around your photo or initials. Everyone in your circles sees it on the map.
      </p>
      {save.isError && (
        <div className="mb-4">
          <Notice tone="error">Your border wasn’t saved. {describeError(save.error)}</Notice>
        </div>
      )}
      <FramePicker
        name={profile.display_name}
        url={profile.avatar_url}
        value={current}
        onChange={(frame) => save.mutate(frame)}
      />
    </section>
  )
}
