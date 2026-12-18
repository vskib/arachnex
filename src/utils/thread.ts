import type { SafetyThread } from '@/types/activity'

const MIN = 60_000
export const THREAD_NOTE_MAX = 60
export const THREAD_MIN_MINUTES = 5
/** When the person who tied it is reminded that time is nearly up. */
export const REMIND_BEFORE_MS = 10 * MIN

export const formatClock = (d: Date | string) => new Date(d).toLocaleTimeString(undefined, { timeStyle: 'short' })

export const hasSnapped = (t: SafetyThread, now: Date) => new Date(t.dueAt).getTime() <= now.getTime()

/**
 * Someone else's thread only counts as snapped if the server still had it
 * after it was due. Otherwise a phone that just lost its signal, or hasn't
 * refreshed yet, would raise the alarm for someone who arrived.
 */
export const confirmedSnapped = (t: SafetyThread, fetchedAt: number, now: Date) =>
  hasSnapped(t, now) && fetchedAt >= new Date(t.dueAt).getTime()

/** How far along the thread is, 0 to 1. */
export function threadProgress(t: Pick<SafetyThread, 'tiedAt' | 'dueAt'>, now: Date): number {
  const start = new Date(t.tiedAt).getTime()
  const span = new Date(t.dueAt).getTime() - start
  return span <= 0 ? 1 : Math.min(1, Math.max(0, (now.getTime() - start) / span))
}

/** Whole seconds as "2:45", or "1:05:09" from an hour up. */
function clockFace(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** "2:45 left" or "0:12 late", to the second. */
export function threadTiming(t: SafetyThread, now: Date): string {
  const left = new Date(t.dueAt).getTime() - now.getTime()
  return left > 0 ? `${clockFace(Math.ceil(left / 1000) * 1000)} left` : `${clockFace(-left)} late`
}

/** "HH:MM" for a time field, rounded up to the next 5 minutes. */
export function timeFieldIn(minutes: number, now: Date): string {
  const d = new Date(Math.ceil((now.getTime() + minutes * MIN) / (5 * MIN)) * 5 * MIN)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** The next time the clock shows `time`: later today, or else tomorrow. */
export function nextOccurrence(time: string, now: Date): Date | null {
  const m = /^(\d{2}):(\d{2})/.exec(time)
  if (!m) return null
  const d = new Date(now)
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1)
  return d
}

export const minutesUntil = (d: Date, now: Date) => Math.min(1440, Math.ceil((d.getTime() - now.getTime()) / MIN))
