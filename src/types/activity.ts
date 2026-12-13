import type { ActivityEventType, SosStatus } from './database'

export interface ActivityEntry {
  id: string
  circleId: string
  actorId: string | null
  type: ActivityEventType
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
  tiedAt: string
  dueAt: string
  checkingBy: { userId: string; name: string } | null
}

export interface NotificationSettings {
  members: boolean
  checkIns: boolean
  sharing: boolean
  /** Entries up to this server time have been seen. */
  seenAt: string | null
}
