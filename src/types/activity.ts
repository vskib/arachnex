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

export interface NotificationSettings {
  members: boolean
  checkIns: boolean
  sharing: boolean
  /** Entries up to this server time have been seen. */
  seenAt: string | null
}
