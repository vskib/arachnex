import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { mergeLocation, toMemberLocation } from '@/services/location'
import { subscribeToCircle, type RealtimeStatus } from '@/services/realtime'
import type { MemberLocation } from '@/types/location'
import { locationKeys } from './useLocation'
import { circleKeys } from './useCircle'
import { activityKeys } from './useActivity'
import { alertKeys } from './useAlerts'
import { placeKeys } from './usePlaces'
import { threadKeys } from './useThreads'

/**
 * Live locations for the circle on the map. Only consented locations of
 * current members arrive. Sharing changes trigger a refetch (pausing hides a
 * marker); merges ignore duplicate and out-of-order rows.
 */
export function useCircleRealtime(circleId: string | undefined): RealtimeStatus {
  const qc = useQueryClient()
  // Status reported by the channel, tagged with the circle it belongs to so
  // a switch of circle reads as "connecting" until the new channel reports.
  const [reported, setReported] = useState<{ circleId: string; status: RealtimeStatus } | null>(null)

  useEffect(() => {
    if (!circleId) return
    const refetch = () => void qc.invalidateQueries({ queryKey: locationKeys.circle(circleId) })
    const onLocation = (row: Record<string, unknown>) => {
      const loc = toMemberLocation(row as Parameters<typeof toMemberLocation>[0])
      if (!loc || loc.circleId !== circleId) return
      qc.setQueryData<MemberLocation[]>(locationKeys.circle(circleId), (old) => mergeLocation(old ?? [], loc))
    }
    const onSharingChange = () => {
      refetch()
      void qc.invalidateQueries({ queryKey: circleKeys.members(circleId) })
    }
    return subscribeToCircle(
      circleId,
      'locations',
      [
        { table: 'member_locations', event: 'INSERT', onChange: onLocation },
        { table: 'member_locations', event: 'UPDATE', onChange: onLocation },
        { table: 'location_shares', event: '*', onChange: onSharingChange },
      ],
      refetch,
      (status) => setReported({ circleId, status }),
    )
  }, [circleId, qc])

  if (!circleId) return 'off'
  return reported?.circleId === circleId ? reported.status : 'connecting'
}

/**
 * Activity and SOS alerts for every circle the user is in, on any page.
 * Events only trigger refetches, so the database stays the source of truth.
 */
export function useFeedRealtime(circleIds: string[]) {
  const qc = useQueryClient()
  const key = circleIds.slice().sort().join(',')

  useEffect(() => {
    if (!key) return
    const refreshAlerts = () => void qc.invalidateQueries({ queryKey: alertKeys.all })
    const refreshArrivals = () => void qc.invalidateQueries({ queryKey: placeKeys.alerts })
    const refreshThreads = () => void qc.invalidateQueries({ queryKey: threadKeys.all })

    const cleanups = key.split(',').flatMap((circleId) => {
      const refreshActivity = () => {
        void qc.invalidateQueries({ queryKey: activityKeys.circle(circleId) })
        void qc.invalidateQueries({ queryKey: activityKeys.notifications })
      }
      const onActivity = (row: Record<string, unknown>) => {
        refreshActivity()
        // Leaving takes the person's thread along; a removed place, its destination.
        if (/^(thread_|member_|place_removed)/.test(String(row.event_type))) refreshThreads()
        if (/^place_/.test(String(row.event_type))) void qc.invalidateQueries({ queryKey: placeKeys.circle(circleId) })
        // Joins, departures and ownership changes alter the roster.
        if (/^(member|owner)_/.test(String(row.event_type))) {
          void qc.invalidateQueries({ queryKey: circleKeys.members(circleId) })
          void qc.invalidateQueries({ queryKey: ['circles'] })
        }
      }
      return [
        subscribeToCircle(
          circleId,
          'activity',
          [{ table: 'activity_logs', event: 'INSERT', onChange: onActivity }],
          () => {
            refreshActivity()
            refreshThreads()
          },
        ),
        subscribeToCircle(
          circleId,
          'alerts',
          [
            { table: 'sos_alerts', event: '*', onChange: refreshAlerts },
            { table: 'sos_acknowledgments', event: 'INSERT', onChange: refreshAlerts },
          ],
          refreshAlerts,
        ),
        // Its own channel: on a database without migration 0013 only this one fails.
        subscribeToCircle(
          circleId,
          'places',
          [
            { table: 'place_alerts', event: 'INSERT', onChange: refreshArrivals },
            { table: 'place_alerts', event: 'UPDATE', onChange: refreshArrivals },
          ],
          refreshArrivals,
        ),
      ]
    })
    return () => cleanups.forEach((stop) => stop())
  }, [key, qc])
}
