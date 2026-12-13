import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { usePlaceAlerts } from './usePlaces'
import { ACTIVITY_PAGE_SIZE, checkIn, listActivity, listNotifications, type ActivityCursor } from '@/services/activity'
import { DEFAULT_SETTINGS, getNotificationSettings, saveNotificationSettings } from '@/services/notification'
import type { ActivityEntry, NotificationSettings } from '@/types/activity'
import type { PlaceAlert } from '@/types/place'

export const activityKeys = {
  circle: (circleId: string) => ['activity', circleId] as const,
  notifications: ['notifications'] as const,
  settings: (uid: string | undefined) => ['notification-settings', uid] as const,
}

export function useCircleActivity(circleId: string | undefined) {
  return useInfiniteQuery({
    queryKey: activityKeys.circle(circleId ?? ''),
    queryFn: ({ pageParam }) => listActivity(circleId!, pageParam),
    initialPageParam: null as ActivityCursor | null,
    getNextPageParam: (last) => {
      const tail = last.length === ACTIVITY_PAGE_SIZE ? last[last.length - 1] : undefined
      return tail ? { createdAt: tail.createdAt, id: tail.id } : null
    },
    enabled: Boolean(circleId),
  })
}

export function useCheckIn(circleId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (note?: string) => checkIn(circleId, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: activityKeys.circle(circleId) }),
  })
}

export function useNotificationSettings() {
  const { user } = useAuth()
  return useQuery({
    queryKey: activityKeys.settings(user?.id),
    queryFn: () => getNotificationSettings(user!.id),
    enabled: Boolean(user),
  })
}

export function useSaveNotificationSettings() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const key = activityKeys.settings(user?.id)
  return useMutation({
    mutationFn: (change: Partial<NotificationSettings>) => saveNotificationSettings(user!.id, change),
    onSuccess: (_d, change) => {
      qc.setQueryData<NotificationSettings>(key, (old) => ({ ...(old ?? DEFAULT_SETTINGS), ...change }))
    },
  })
}

const toEntry = (a: PlaceAlert): ActivityEntry => ({
  id: a.key,
  circleId: a.circleId,
  actorId: a.userId,
  type: a.kind === 'arrived' ? 'place_arrived' : 'place_left',
  metadata: { actor_name: a.userName, place_name: a.placeName },
  createdAt: a.at,
})

/** What other people did recently, filtered by the user's preferences. */
export function useNotifications() {
  const { user } = useAuth()
  const { data: settings } = useNotificationSettings()
  const { data: placeAlerts } = usePlaceAlerts()
  const query = useQuery({
    queryKey: [...activityKeys.notifications, user?.id, settings?.members, settings?.checkIns, settings?.sharing, settings?.places],
    queryFn: () => listNotifications(user!.id, settings!),
    enabled: Boolean(user && settings),
    // Safety net behind realtime.
    refetchInterval: 120_000,
  })
  const seenAt = settings?.seenAt ? new Date(settings.seenAt).getTime() : 0
  const isUnread = (createdAt: string) => new Date(createdAt).getTime() > seenAt
  const arrivals = settings?.places ? (placeAlerts ?? []).filter((a) => a.userId !== user?.id).map(toEntry) : []
  const items = [...(query.data ?? []), ...arrivals].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
  return { ...query, items, isUnread, unread: items.filter((i) => isUnread(i.createdAt)).length }
}
