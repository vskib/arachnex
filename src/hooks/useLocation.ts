import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useMySharing } from './useCircle'
import { useAuth } from './useAuth'
import { useBackgroundSharing } from '@/stores/backgroundSharing'
import { backgroundLocationAvailable, reloadAfterLongBackground } from '@/services/backgroundLocation'
import {
  getCircleLocations,
  isTracking,
  queryLocationPermission,
  setBackgroundTracking,
  startTracking,
  stopTracking,
} from '@/services/location'
import { useTrackingStore } from '@/stores/trackingStore'

/**
 * Mounted once in the signed-in layout. Runs the device tracker only while
 * the user shares with at least one circle, and stops it on sign-out
 * (unmount). If the browser hasn't granted location yet, it waits for an
 * explicit tap instead of prompting on page load.
 */
export function useLocationRuntime() {
  const { data: sharing } = useMySharing()
  const sharingAnywhere = sharing ? Object.values(sharing).includes('on') : false
  const setState = useTrackingStore((s) => s.setState)
  const userId = useAuth().user?.id
  const background = useBackgroundSharing((s) => Boolean(userId && s.enabled[userId])) && backgroundLocationAvailable()

  // Before the effect below, so tracking starts with the right source.
  useEffect(() => setBackgroundTracking(background), [background])
  useEffect(() => (background ? reloadAfterLongBackground() : undefined), [background])

  useEffect(() => {
    if (!sharingAnywhere) {
      stopTracking()
      return
    }
    if (isTracking()) return
    // The native service asks Android itself; the WebView's answer is "prompt" after every launch.
    if (background) {
      startTracking()
      return
    }
    let cancelled = false
    void queryLocationPermission().then((perm) => {
      if (cancelled) return
      if (perm === 'granted') startTracking()
      else if (perm === 'denied') setState({ status: 'denied', message: 'Location access is blocked for this site.' })
      else setState({ status: 'permission-required', message: null })
    })
    return () => {
      cancelled = true
    }
  }, [sharingAnywhere, background, setState])

  useEffect(() => () => stopTracking(), [])
}

export const locationKeys = {
  circle: (circleId: string) => ['circle-locations', circleId] as const,
}

/** Latest member locations for a circle; realtime merges into this cache. */
export function useCircleLocations(circleId: string | undefined) {
  return useQuery({
    queryKey: locationKeys.circle(circleId ?? ''),
    queryFn: () => getCircleLocations(circleId!),
    enabled: Boolean(circleId),
    // Safety net behind realtime (missed events, sleeping tabs).
    refetchInterval: 60_000,
  })
}

/** Re-render every `ms` so "x min ago" and live/stale labels stay true. */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}
