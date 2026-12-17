import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import {
  amIDeveloper,
  deleteAnnouncement,
  latestAnnouncement,
  listAnnouncements,
  listFeedback,
  pinnedAnnouncement,
  sendAnnouncement,
  setAnnouncementPin,
} from '@/services/announcements'

export const announcementKeys = {
  all: ['announcements'] as const,
  latest: (uid: string | undefined) => ['announcements', 'latest', uid] as const,
  pinned: (uid: string | undefined) => ['announcements', 'pinned', uid] as const,
  developer: (uid: string | undefined) => ['announcements', 'developer', uid] as const,
  sent: (uid: string | undefined) => ['announcements', 'sent', uid] as const,
  feedback: (uid: string | undefined) => ['announcements', 'feedback', uid] as const,
}

/** For the bell: only once signed in, since only signed-in users may read them. */
export function useLatestAnnouncement() {
  const { user } = useAuth()
  return useQuery({
    queryKey: announcementKeys.latest(user?.id),
    queryFn: latestAnnouncement,
    enabled: Boolean(user),
    refetchOnWindowFocus: true,
    refetchInterval: 15 * 60_000,
  })
}

export function usePinnedAnnouncement() {
  const { user } = useAuth()
  return useQuery({
    queryKey: announcementKeys.pinned(user?.id),
    queryFn: pinnedAnnouncement,
    enabled: Boolean(user),
    refetchOnWindowFocus: true,
    refetchInterval: 15 * 60_000,
  })
}

export function useIsDeveloper() {
  const { user } = useAuth()
  return useQuery({ queryKey: announcementKeys.developer(user?.id), queryFn: amIDeveloper, enabled: Boolean(user) })
}

export function useSentAnnouncements(enabled: boolean) {
  const { user } = useAuth()
  return useQuery({ queryKey: announcementKeys.sent(user?.id), queryFn: listAnnouncements, enabled })
}

export function useAppFeedback(enabled: boolean) {
  const { user } = useAuth()
  return useQuery({ queryKey: announcementKeys.feedback(user?.id), queryFn: listFeedback, enabled })
}

function useAnnouncementMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => fn(v),
    onSettled: () => qc.invalidateQueries({ queryKey: announcementKeys.all }),
  })
}

export const useSendAnnouncement = () => useAnnouncementMutation(sendAnnouncement)
export const useSetAnnouncementPin = () =>
  useAnnouncementMutation((v: { id: string; pinned: boolean }) => setAnnouncementPin(v.id, v.pinned))
export const useDeleteAnnouncement = () => useAnnouncementMutation(deleteAnnouncement)
