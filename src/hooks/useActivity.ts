import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { ACTIVITY_PAGE_SIZE, checkIn, listActivity, listNotifications, type ActivityCursor } from '@/services/activity'
import { DEFAULT_SETTINGS, getNotificationSettings, saveNotificationSettings } from '@/services/notification'
import type { NotificationSettings } from '@/types/activity'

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

/** What other people did recently, filtered by the user's preferences. */
export function useNotifications() {
  const { user } = useAuth()
  const { data: settings } = useNotificationSettings()
  const query = useQuery({
    queryKey: [...activityKeys.notifications, user?.id, settings?.members, settings?.checkIns, settings?.sharing],
    queryFn: () => listNotifications(user!.id, settings!),
    enabled: Boolean(user && settings),
    // Safety net behind realtime.
    refetchInterval: 120_000,
  })
  const seenAt = settings?.seenAt ? new Date(settings.seenAt).getTime() : 0
  const isUnread = (createdAt: string) => new Date(createdAt).getTime() > seenAt
  const items = query.data ?? []
  return { ...query, items, isUnread, unread: items.filter((i) => isUnread(i.createdAt)).length }
}
