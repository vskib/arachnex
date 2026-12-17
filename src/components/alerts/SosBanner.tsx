import { Link, useLocation } from 'react-router'
import { Siren } from '@/components/ui/icons'
import { useAuth } from '@/hooks/useAuth'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useMyCircles } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { useRingingAlertIds, useUnansweredAlertIds } from '@/hooks/useSosSiren'
import { useSirenStore } from '@/stores/sirenStore'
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
  const ringing = useRingingAlertIds()
  const unanswered = useUnansweredAlertIds()
  const unlocked = useSirenStore((s) => s.unlocked)
  const silence = useSirenStore((s) => s.silence)
  if (!alerts || !user) return null

  // Stops the sound, the vibration and the red flash.
  const silenceButton = unanswered.length > 0 && (
    <button
      type="button"
      onClick={() => silence(unanswered)}
      className="mr-3 min-h-11 shrink-0 rounded-ctl border border-current px-3 text-sm font-medium"
    >
      Silence
    </button>
  )
  // The SOS page shows the alerts itself; it only needs a way to stop the noise.
  if (pathname === '/sos') {
    return silenceButton ? (
      <div className="flex min-h-12 items-center gap-3 bg-alert py-1 pl-4 text-sm font-medium text-abyss md:pl-6">
        <Siren className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{unlocked && ringing.length > 0 ? 'The SOS alarm is on.' : 'An SOS needs your response.'}</span>
        {silenceButton}
      </div>
    ) : null
  }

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
    <div
      role="alert"
      className={`flex items-center ${first ? 'bg-alert text-abyss' : 'border-b border-alert/60 bg-deep text-white'}`}
    >
      <Link to="/sos" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-sm font-medium md:px-6">
        <Siren className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{text}</span>
        <span className="shrink-0 underline underline-offset-2">{first ? 'Respond' : 'View'}</span>
      </Link>
      {silenceButton}
    </div>
  )
}
