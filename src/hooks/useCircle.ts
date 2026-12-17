import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { useCircleStore } from '@/stores/circleStore'
import {
  createCircle,
  getCircleMembers,
  getMySharing,
  leaveCircle,
  listMyCircles,
  removeMember,
  setMemberRole,
  transferOwnership,
  renameCircle,
  setSharing,
} from '@/services/circle'
import { acceptInvitation, createInvitation, listInvitations, revokeInvitation } from '@/services/invitation'
import type { SharingMode } from '@/types/database'

export const circleKeys = {
  mine: (uid: string | undefined) => ['circles', uid] as const,
  members: (circleId: string) => ['circle-members', circleId] as const,
  invitations: (circleId: string) => ['invitations', circleId] as const,
  mySharing: (uid: string | undefined) => ['my-sharing', uid] as const,
}

export function useMyCircles() {
  const { user } = useAuth()
  return useQuery({
    queryKey: circleKeys.mine(user?.id),
    queryFn: () => listMyCircles(user!.id),
    enabled: Boolean(user),
    // Notices being removed from a circle, which realtime can't deliver.
    refetchInterval: 60_000,
  })
}

/**
 * The circle currently in focus. Falls back to the first circle when the
 * remembered one is gone (left, removed, deleted) or nothing is remembered.
 */
export function useSelectedCircle() {
  const circlesQuery = useMyCircles()
  const selectedId = useCircleStore((s) => s.selectedCircleId)
  const selectCircle = useCircleStore((s) => s.selectCircle)
  const circles = circlesQuery.data
  const selected = circles?.find((c) => c.id === selectedId) ?? circles?.[0] ?? null

  useEffect(() => {
    if (circles && (selected?.id ?? null) !== selectedId) selectCircle(selected?.id ?? null)
  }, [circles, selected?.id, selectedId, selectCircle])

  return {
    ...circlesQuery,
    // Offline, a query is paused rather than "loading". Not knowing the
    // circles yet must never read as having none.
    isLoading: circlesQuery.isPending,
    circles: circles ?? [],
    selected,
    selectCircle,
  }
}

export function useCircleMembers(circleId: string | undefined) {
  return useQuery({
    queryKey: circleKeys.members(circleId ?? ''),
    queryFn: () => getCircleMembers(circleId!),
    enabled: Boolean(circleId),
  })
}

export function useMySharing() {
  const { user } = useAuth()
  return useQuery({
    queryKey: circleKeys.mySharing(user?.id),
    queryFn: () => getMySharing(user!.id),
    enabled: Boolean(user),
  })
}

export function useInvitations(circleId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: circleKeys.invitations(circleId ?? ''),
    queryFn: () => listInvitations(circleId!),
    enabled: Boolean(circleId) && enabled,
  })
}

/** Invalidate everything circle-related; cheap at this app's scale. */
function useInvalidateCircles() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['circles'] }),
      qc.invalidateQueries({ queryKey: ['circle-members'] }),
      qc.invalidateQueries({ queryKey: ['invitations'] }),
      qc.invalidateQueries({ queryKey: ['my-sharing'] }),
      qc.invalidateQueries({ queryKey: ['profile'] }),
    ])
}

export function useCreateCircle() {
  const invalidate = useInvalidateCircles()
  const selectCircle = useCircleStore((s) => s.selectCircle)
  return useMutation({
    mutationFn: ({ name, description }: { name: string; description?: string }) => createCircle(name, description),
    onSuccess: async (id) => {
      selectCircle(id)
      await invalidate()
    },
  })
}

export function useRenameCircle() {
  const invalidate = useInvalidateCircles()
  return useMutation({
    mutationFn: ({ circleId, name }: { circleId: string; name: string }) => renameCircle(circleId, name),
    onSuccess: invalidate,
  })
}

export function useLeaveCircle() {
  const invalidate = useInvalidateCircles()
  return useMutation({ mutationFn: (circleId: string) => leaveCircle(circleId), onSuccess: invalidate })
}

export function useRemoveMember() {
  const invalidate = useInvalidateCircles()
  return useMutation({
    mutationFn: ({ circleId, userId }: { circleId: string; userId: string }) => removeMember(circleId, userId),
    onSuccess: invalidate,
  })
}

export function useSetMemberRole() {
  const invalidate = useInvalidateCircles()
  return useMutation({
    mutationFn: ({ circleId, userId, role }: { circleId: string; userId: string; role: 'admin' | 'member' }) =>
      setMemberRole(circleId, userId, role),
    onSuccess: invalidate,
  })
}

export function useTransferOwnership() {
  const invalidate = useInvalidateCircles()
  return useMutation({
    mutationFn: ({ circleId, userId }: { circleId: string; userId: string }) => transferOwnership(circleId, userId),
    onSuccess: invalidate,
  })
}

export function useSetSharing() {
  const invalidate = useInvalidateCircles()
  return useMutation({
    mutationFn: ({ circleId, mode }: { circleId: string; mode: SharingMode }) => setSharing(circleId, mode),
    onSuccess: invalidate,
  })
}

export function useCreateInvitation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ circleId, hours, maxUses }: { circleId: string; hours: number; maxUses: number }) =>
      createInvitation(circleId, hours, maxUses),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: circleKeys.invitations(v.circleId) }),
  })
}

export function useRevokeInvitation(circleId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) => revokeInvitation(invitationId),
    onSuccess: () => qc.invalidateQueries({ queryKey: circleKeys.invitations(circleId) }),
  })
}

export function useAcceptInvitation() {
  const invalidate = useInvalidateCircles()
  const selectCircle = useCircleStore((s) => s.selectCircle)
  return useMutation({
    mutationFn: (token: string) => acceptInvitation(token),
    onSuccess: async ({ circleId }) => {
      selectCircle(circleId)
      await invalidate()
    },
  })
}
