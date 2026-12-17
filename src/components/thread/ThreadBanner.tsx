import { Link, useLocation } from 'react-router'
import { Spline } from '@/components/ui/icons'
import { useAuth } from '@/hooks/useAuth'
import { useMyCircles } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { useThreads } from '@/hooks/useThreads'
import { useCircleStore } from '@/stores/circleStore'
import { confirmedSnapped, formatClock, hasSnapped, REMIND_BEFORE_MS } from '@/utils/thread'

/**
 * On every page: someone's thread snapped, or mine is nearly due. Outlined
 * rather than solid red, which is kept for an SOS: late isn't yet an emergency.
 */
export function ThreadBanner() {
  const { user } = useAuth()
  const { data: threads, dataUpdatedAt } = useThreads()
  const { data: circles } = useMyCircles()
  const selected = useCircleStore((s) => s.selectedCircleId)
  const selectCircle = useCircleStore((s) => s.selectCircle)
  const { pathname } = useLocation()
  const now = useNow(15_000)
  if (!threads || !user) return null

  const late = threads.filter(
    (t) => t.ownerId !== user.id && t.checkingBy?.userId !== user.id && confirmedSnapped(t, dataUpdatedAt, now),
  )
  const mineDue = threads.filter(
    (t) => t.ownerId === user.id && new Date(t.dueAt).getTime() - now.getTime() <= REMIND_BEFORE_MS,
  )
  // My own come first: one tap from me settles it for everyone. The Activity
  // page already shows the selected circle's threads.
  const t = [...mineDue, ...late].find((x) => pathname !== '/activity' || x.circleId !== selected)
  if (!t) return null

  const mine = t.ownerId === user.id
  const circle = circles?.find((c) => c.id === t.circleId)?.name ?? 'your circle'
  const due = formatClock(t.dueAt)
  const others = late.length > 1 ? ` (and ${late.length - 1} more)` : ''
  const text = mine
    ? hasSnapped(t, now)
      ? `Your thread snapped at ${due}. ${circle} can see you’re late.`
      : `Are you there yet? ${circle} is told at ${due}.`
    : `${t.ownerName}’s thread to ${circle} snapped at ${due}${others}. ${
        t.checkingBy ? `${t.checkingBy.name} is checking.` : 'No one is checking yet.'
      }`

  return (
    <div role="alert" className="border-b border-alert/60 bg-deep text-white">
      <Link
        to="/activity"
        onClick={() => selectCircle(t.circleId)}
        className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm font-medium md:px-6"
      >
        <Spline className="size-5 shrink-0 text-alert" aria-hidden="true" />
        <span className="min-w-0 flex-1">{text}</span>
        <span className="shrink-0 underline underline-offset-2">{mine ? 'I’m safe' : 'Help'}</span>
      </Link>
    </div>
  )
}
