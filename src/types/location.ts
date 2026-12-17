/** A cleaned-up GPS fix from this device. */
export interface Fix {
  latitude: number
  longitude: number
  accuracy: number
  speed: number | null
  heading: number | null
  /** When the device took the fix (GPS time), not when it was sent. */
  recordedAt: Date
}

/** A member's latest location as stored on the server. */
export interface MemberLocation {
  userId: string
  circleId: string
  latitude: number
  longitude: number
  accuracyM: number | null
  speedMps: number | null
  heading: number | null
  recordedAt: string
  receivedAt: string
  /** Battery when this was sent. Absent or null if the phone didn't say. */
  batteryPct?: number | null
  charging?: boolean | null
}

/**
 * This device's sharing state, shown to the user.
 *   idle                 not sharing with any circle; nothing running
 *   permission-required  sharing is on but the browser hasn't granted access
 *   denied               the user blocked location for this site
 *   acquiring            waiting for the first GPS fix
 *   active               fixes are being received and sent
 *   updating             a send is in flight
 *   background           app hidden; the browser may suspend updates
 *   offline              no network; latest fix will be sent on reconnect
 *   unavailable          the device can't determine a location right now
 *   unsupported          this browser has no Geolocation API
 */
export type TrackingStatus =
  | 'idle'
  | 'permission-required'
  | 'denied'
  | 'acquiring'
  | 'active'
  | 'updating'
  | 'background'
  | 'offline'
  | 'unavailable'
  | 'unsupported'

export type SubmitResult =
  | { accepted: true; circles: number }
  | { accepted: false; reason: 'too_soon'; retryAfterMs: number }
  | { accepted: false; reason: 'not_sharing' | 'out_of_order' }

/** How fresh another member's location is, for markers and lists. */
export type Freshness = 'live' | 'stale' | 'none'
