import type { CircleRole, SharingMode } from './database'

/** A circle the current user is an active member of. */
export interface CircleSummary {
  id: string
  name: string
  description: string | null
  myRole: CircleRole
}

export interface CircleMember {
  userId: string
  role: CircleRole
  joinedAt: string
  displayName: string
  username: string
  avatarUrl: string | null
  /** Chosen border, as stored. See toFrameId(). */
  avatarFrame: string | null
  sharing: SharingMode
  /** When sharing was turned on (on) or paused (paused); null when off. */
  sharingChangedAt: string | null
  /** Lets the circle know when they arrive at or leave its places. */
  announcesPlaces: boolean
}

export interface InvitationPreview {
  circleId: string
  circleName: string
  inviterDisplayName: string
  inviterUsername: string
  memberCount: number
  expiresAt: string
  alreadyMember: boolean
}

export interface CreatedInvitation {
  id: string
  token: string
  /** Null until migration 0010 is applied. */
  code: string | null
  url: string
  expiresAt: string
  maxUses: number
}

export type InvitationState = 'active' | 'expired' | 'revoked' | 'used'

export interface InvitationListItem {
  id: string
  createdBy: string
  createdAt: string
  expiresAt: string
  maxUses: number
  uses: number
  state: InvitationState
}
