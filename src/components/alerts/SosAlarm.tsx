import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Siren } from 'lucide-react'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useMyCircles } from '@/hooks/useCircle'
import { useUnansweredAlertIds } from '@/hooks/useSosSiren'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'

/**
 * Takes over the screen for someone else's SOS. A closed web app can't ring,
 * so this is what a tap on the notification lands on: one big button to start
 * the alarm (browsers need that tap) and a way through to respond.
 */
export function SosAlarm() {
  const unanswered = useUnansweredAlertIds()
  const [closed, setClosed] = useState<string[]>([])
  const ids = unanswered.filter((id) => !closed.includes(id))
  if (ids.length === 0) return null
  return <AlarmScreen ids={ids} onClose={() => setClosed((c) => [...c, ...ids])} />
}

function AlarmScreen({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const { data: alerts } = useOpenAlerts()
  const { data: circles } = useMyCircles()
  const navigate = useNavigate()
  const enabled = useSirenStore((s) => s.enabled)
  const silence = useSirenStore((s) => s.silence)
  // Not derived from `unlocked`: that flips on finger-down, and the button
  // would turn into Silence before the same tap's click landed on it.
  const [sounding, setSounding] = useState(() => useSirenStore.getState().unlocked && siren.ready())

  useEffect(() => {
    // Phones suspend audio in the background, so ask again on the way back.
    const check = () => {
      if (document.visibilityState === 'visible') setSounding(useSirenStore.getState().unlocked && siren.ready())
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  const first = alerts?.find((a) => ids.includes(a.id))
  if (!first) return null
  const circle = circles?.find((c) => c.id === first.circleId)?.name ?? 'your circle'

  const sound = () => {
    siren.unlock()
    useSirenStore.getState().setUnlocked()
    siren.nudge()
    setSounding(true)
  }
  const respond = () => {
    onClose()
    void navigate('/sos')
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sos-alarm-title"
      className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-8 overflow-y-auto bg-abyss/95 px-6 py-[max(2rem,env(safe-area-inset-top))] text-center text-white"
    >
      <div className="ax-sos-flash" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-4">
        <span className="grid size-24 place-items-center rounded-full bg-alert text-abyss">
          <Siren className="size-12" aria-hidden="true" />
        </span>
        <h2 id="sos-alarm-title" className="text-3xl font-semibold break-words">
          {first.senderName} needs help
        </h2>
        <p className="text-lg">
          SOS to {circle}
          {ids.length > 1 && ` (and ${ids.length - 1} more)`}
        </p>
      </div>
      <div className="relative flex w-full max-w-sm flex-col gap-3">
        {enabled && sounding ? (
          <button
            type="button"
            onClick={() => {
              silence(ids)
              respond()
            }}
            className="min-h-16 rounded-panel bg-alert text-xl font-semibold text-abyss"
          >
            Silence
          </button>
        ) : enabled ? (
          <button type="button" onClick={sound} className="min-h-16 rounded-panel bg-alert text-xl font-semibold text-abyss">
            Sound the alarm
          </button>
        ) : null}
        <button type="button" onClick={respond} className="min-h-14 rounded-panel border border-current text-lg font-medium">
          View and respond
        </button>
      </div>
    </div>
  )
}
