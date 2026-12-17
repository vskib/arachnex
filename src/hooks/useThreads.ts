import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { activityKeys } from './useActivity'
import { useAuth } from './useAuth'
import { useMyCircles } from './useCircle'
import { useNow } from './useLocation'
import { showDeviceNotification } from '@/services/notification'
import { sweepRidePhotos, type NewRide } from '@/services/ride'
import { checkOnThread, extendThread, listThreads, releaseThread, tieThread, type NewThread } from '@/services/thread'
import { useRideUploads } from '@/stores/rideUploads'
import { confirmedSnapped, formatClock, REMIND_BEFORE_MS } from '@/utils/thread'

export const threadKeys = {
  all: ['threads'] as const,
  open: (uid: string | undefined) => ['threads', uid] as const,
}

/** Open safety threads in every circle the user is in. */
export function useThreads() {
  const { user } = useAuth()
  return useQuery({
    queryKey: threadKeys.open(user?.id),
    queryFn: listThreads,
    enabled: Boolean(user),
    // Push may be off or late when a thread snaps, so each app also notices by
    // itself, and asks the server to be sure. Keep asking in the background too.
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
  })
}

function useThreadMutation<V>(mutationFn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => mutationFn(v),
    // Wait for the fresh list, so a button can't be pressed on a thread that
    // has gone. Also after a failure: it may have just been let go.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['activity'] })
      void qc.invalidateQueries({ queryKey: activityKeys.notifications })
      return qc.invalidateQueries({ queryKey: threadKeys.all })
    },
  })
}

async function tieWithRide({ ride, ...thread }: NewThread & { ride?: NewRide }) {
  const id = await tieThread(thread)
  // Not waited for: the timer is what protects them, and photos can be slow.
  if (ride && (ride.plate || ride.files.length > 0)) void useRideUploads.getState().send(id, ride)
}

export const useTieThread = () => useThreadMutation(tieWithRide)
export const useExtendThread = () => useThreadMutation(extendThread)
export const useCheckOnThread = () => useThreadMutation(checkOnThread)
export const useReleaseThread = () =>
  useThreadMutation((v: string | { threadId: string; pin: string }) =>
    typeof v === 'string' ? releaseThread(v) : releaseThread(v.threadId, v.pin),
  )

/**
 * Mounted once in the signed-in layout. If the app is in the background and
 * the user opted in to device notifications: says when someone's thread snaps,
 * and reminds them of their own shortly before.
 */
export function useThreadRuntime() {
  const { user } = useAuth()

  // Photos from threads of mine that have ended, however they ended.
  const open = useThreads().data
  const mineKey = open?.filter((t) => t.ownerId === user?.id).map((t) => t.id).sort().join()
  const uid = user?.id
  useEffect(() => {
    if (uid && mineKey !== undefined) void sweepRidePhotos(uid).catch(() => {})
  }, [uid, mineKey])

  const { data: threads, dataUpdatedAt } = useThreads()
  const { data: circles } = useMyCircles()
  const now = useNow(15_000)
  const announced = useRef(new Set<string>())

  useEffect(() => {
    if (!threads || !circles || !user) return
    for (const t of threads) {
      const mine = t.ownerId === user.id
      const due = new Date(t.dueAt).getTime()
      const ready = mine ? due - now.getTime() <= REMIND_BEFORE_MS : confirmedSnapped(t, dataUpdatedAt, now)
      // More time gives a thread a new due time, so it can be announced again.
      const key = t.id + t.dueAt
      if (!ready || announced.current.has(key)) continue
      announced.current.add(key)
      if (document.visibilityState === 'visible') continue // the in-app banner is on screen
      const circle = circles.find((c) => c.id === t.circleId)?.name ?? 'your circle'
      const [title, body]: [string, string] = mine
        ? ['Are you there yet?', `Let go of your thread, or ${circle} is told you’re late at ${formatClock(t.dueAt)}.`]
        : [`${t.ownerName}’s thread snapped`, `Due ${formatClock(t.dueAt)}, not heard from since. Open ARACHNEX.`]
      showDeviceNotification({ title, body, tag: `thread-${t.id}`, key: String(due), url: '/activity' }).catch(
        (err: unknown) => console.error('[thread] device notification failed', err),
      )
    }
  }, [threads, dataUpdatedAt, circles, user, now])
}
