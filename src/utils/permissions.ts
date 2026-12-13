import type { CircleRole } from '@/types/database'

/**
 * UI-side role checks, used only to decide what to show.
 * The database enforces the same rules independently (RLS + functions);
 * hiding a button here is never the security boundary.
 */
export const canManageInvitations = (role: CircleRole | null | undefined) =>
  role === 'owner' || role === 'admin'

export const canRemoveMember = (actor: CircleRole | null | undefined, target: CircleRole) => {
  if (actor === 'owner') return target !== 'owner'
  if (actor === 'admin') return target === 'member'
  return false
}

export const canEditCircle = (role: CircleRole | null | undefined) => role === 'owner' || role === 'admin'

/** Whoever added it, or the owner/an admin. Mirrors remove_place(). */
export const canRemovePlace = (role: CircleRole | null | undefined, addedByMe: boolean) =>
  addedByMe || role === 'owner' || role === 'admin'

/** The sender, or the owner/an admin if the sender can't. Mirrors close_sos(). */
export const canResolveAlert = (role: CircleRole | null | undefined, isSender: boolean) =>
  isSender || role === 'owner' || role === 'admin'
