/** Locations older than this are shown as "Last seen" rather than live. */
export const STALE_AFTER_MS = 5 * 60 * 1000

/** Relative time like "just now", "4 min ago", "2 h ago", "3 d ago". */
export function formatRelativeTime(iso: string | Date, now: Date = new Date()): string {
  const then = typeof iso === 'string' ? new Date(iso) : iso
  const diff = now.getTime() - then.getTime()
  if (Number.isNaN(diff)) return 'unknown'
  if (diff < 0) return 'just now' // clock skew between devices
  const sec = Math.floor(diff / 1000)
  if (sec < 45) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${Math.max(1, min)} min ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} h ago`
  const day = Math.floor(hr / 24)
  return `${day} d ago`
}

export function isStale(iso: string, now: Date = new Date(), staleAfterMs = STALE_AFTER_MS): boolean {
  const t = new Date(iso).getTime()
  return Number.isNaN(t) || now.getTime() - t > staleAfterMs
}

export function formatCoordinates(lat: number, lng: number, digits = 5): string {
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(digits)}° ${ns}, ${Math.abs(lng).toFixed(digits)}° ${ew}`
}

export function formatAccuracy(meters: number | null | undefined): string {
  if (meters == null) return 'Accuracy unknown'
  if (meters < 1000) return `±${Math.round(meters)} m`
  return `±${(meters / 1000).toFixed(1)} km`
}

/** Two-letter initials for avatar fallbacks. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : (parts[0]?.[1] ?? '')
  return (first + last).toUpperCase()
}
