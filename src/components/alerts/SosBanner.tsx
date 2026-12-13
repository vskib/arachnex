import { Link, useLocation } from 'react-router'
import { Siren } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useMyCircles } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { formatRelativeTime } from '@/utils/formatting'

/**
 * Shown on every page while an alert needs attention: one from someone else
 * that I haven't acknowledged, or my own that is still open.
 */
export function SosBanner() {
  const { user } = useAuth()
  const { data: alerts } = useOpenAlerts()
  const { data: circles } = useMyCircles()
  const { pathname } = useLocation()
  const now = useNow(30_000)
  if (!alerts || !user || pathname === '/sos') return null

  const unseen = alerts.filter((a) => a.senderId !== user.id && !a.acknowledgments.some((k) => k.userId === user.id))
  const first = unseen[0]
  const mine = alerts.find((a) => a.senderId === user.id)
  if (!first && !mine) return null

  const circle = (id: string) => circles?.find((c) => c.id === id)?.name ?? 'your circle'
  const text = first
    ? `${first.senderName} sent an SOS to ${circle(first.circleId)}, ${formatRelativeTime(first.createdAt, now)}${
        unseen.length > 1 ? ` (and ${unseen.length - 1} more)` : ''
      }`
    : `Your SOS to ${circle(mine!.circleId)} is active. ${
        mine!.acknowledgments.length === 0 ? 'No one has seen it yet.' : `Seen by ${mine!.acknowledgments.length}.`
      }`

  return (
    <div role="alert" className={first ? 'bg-alert text-abyss' : 'border-b border-alert/60 bg-deep text-white'}>
      <Link to="/sos" className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm font-medium md:px-6">
        <Siren className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{text}</span>
        <span className="shrink-0 underline underline-offset-2">{first ? 'Respond' : 'View'}</span>
      </Link>
    </div>
  )
}
