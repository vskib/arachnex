import type { ActivityEventType, SosStatus } from './database'

/** Not stored as activity: see PlaceAlert. Shown next to it under the bell. */
export type PlaceEventType = 'place_arrived' | 'place_left'

export interface ActivityEntry {
  id: string
  circleId: string
  actorId: string | null
  type: ActivityEventType | PlaceEventType
  metadata: Record<string, unknown>
  createdAt: string
}

export interface SosAcknowledgment {
  userId: string
  name: string
  at: string
}

export interface SosAlert {
  id: string
  circleId: string
  senderId: string
  senderName: string
  senderAvatarUrl: string | null
  status: SosStatus
  /** The sender's last shared location; null if they weren't sharing, or once closed. */
  location: { latitude: number; longitude: number; accuracyM: number | null; receivedAt: string } | null
  createdAt: string
  closedAt: string | null
  acknowledgments: SosAcknowledgment[]
}

/** An open safety thread. Past dueAt, it has snapped. */
export interface SafetyThread {
  id: string
  circleId: string
  ownerId: string
  ownerName: string
  ownerAvatarUrl: string | null
  /** Where they're headed, in their words. */
  note: string | null
  /** The saved place where it lets go by itself; null if there is none. */
  place: string | null
  tiedAt: string
  dueAt: string
  checkingBy: { userId: string; name: string } | null
}

export interface NotificationSettings {
  members: boolean
  checkIns: boolean
  sharing: boolean
  /** People arriving at or leaving places, and changes to those. */
  places: boolean
  /** Entries up to this server time have been seen. */
  seenAt: string | null
}
