import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { useMyCircles } from './useCircle'
import { activityKeys } from './useActivity'
import { acknowledgeSos, closeSos, createSos, listClosedAlerts, listOpenAlerts } from '@/services/sos'
import { showDeviceNotification } from '@/services/notification'

export const alertKeys = {
  all: ['sos'] as const,
  open: (uid: string | undefined) => ['sos', 'open', uid] as const,
  closed: (circleId: string) => ['sos', 'closed', circleId] as const,
}

/** Open alerts in every circle the user is in. */
export function useOpenAlerts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: alertKeys.open(user?.id),
    queryFn: listOpenAlerts,
    enabled: Boolean(user),
    // An SOS must not depend on realtime alone. Keep polling when the tab is
    // in the background too, as far as the browser allows it.
    refetchInterval: 20_000,
    refetchIntervalInBackground: true,
  })
}

export function useClosedAlerts(circleId: string | undefined) {
  return useQuery({
    queryKey: alertKeys.closed(circleId ?? ''),
    queryFn: () => listClosedAlerts(circleId!),
    enabled: Boolean(circleId),
  })
}

function useAlertMutation<V>(mutationFn: (v: V) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => mutationFn(v),
    // Also after a failure: someone else may have just closed the alert.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: alertKeys.all })
      void qc.invalidateQueries({ queryKey: ['activity'] })
      void qc.invalidateQueries({ queryKey: activityKeys.notifications })
    },
  })
}

export const useCreateSos = () => useAlertMutation(createSos)
export const useAcknowledgeSos = () => useAlertMutation(acknowledgeSos)
export const useCloseSos = () =>
  useAlertMutation(({ alertId, outcome }: { alertId: string; outcome: 'resolved' | 'cancelled' }) =>
    closeSos(alertId, outcome),
  )

/**
 * Mounted once in the signed-in layout. Marks the tab title while an alert
 * from someone else is open, and raises a device notification for a new one
 * if the app is in the background and the user opted in.
 */
export function useAlertRuntime() {
  const { user } = useAuth()
  const { data: alerts } = useOpenAlerts()
  const { data: circles } = useMyCircles()
  const announced = useRef(new Set<string>())
  const count = alerts?.filter((a) => a.senderId !== user?.id).length ?? 0

  useEffect(() => {
    document.title = count > 0 ? `SOS (${count}) · ARACHNEX` : 'ARACHNEX'
    return () => {
      document.title = 'ARACHNEX'
    }
  }, [count])

  useEffect(() => {
    if (!alerts || !circles) return
    for (const a of alerts) {
      if (a.senderId === user?.id || announced.current.has(a.id)) continue
      announced.current.add(a.id)
      if (document.visibilityState === 'visible') continue // the in-app banner is on screen
      const circle = circles.find((c) => c.id === a.circleId)?.name ?? 'your circle'
      showDeviceNotification({
        title: `SOS from ${a.senderName}`,
        body: `${circle}. Open ARACHNEX to respond.`,
        tag: `sos-${a.id}`,
        key: 'sos',
        url: '/sos',
      }).catch((err: unknown) => console.error('[sos] device notification failed', err))
    }
  }, [alerts, circles, user?.id])
}
