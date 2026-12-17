import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Siren } from '@/components/ui/icons'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useMyCircles } from '@/hooks/useCircle'
import { useUnansweredAlertIds } from '@/hooks/useSosSiren'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'
import { useAccessibilityStore } from '@/stores/accessibilityStore'

/**
 * Opens over the app for someone else's SOS. A closed web app can't ring, so
 * this is what a tap on the notification lands on. It starts the alarm itself
 * where the browser allows, and offers a button where it doesn't.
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
  const screenFlash = useAccessibilityStore((s) => s.screenFlash)
  // Not derived from `unlocked`: that flips on finger-down, and the button
  // would turn into Silence before the same tap's click landed on it.
  const [sounding, setSounding] = useState(() => useSirenStore.getState().unlocked && siren.ready())

  useEffect(() => {
    if (!enabled) return
    let attempt = 0
    const tryToSound = () => {
      if (document.visibilityState !== 'visible') return
      const mine = ++attempt
      setSounding(useSirenStore.getState().unlocked && siren.ready())
      void siren.autoplay().then((ok) => {
        if (!ok || mine !== attempt) return
        useSirenStore.getState().setUnlocked()
        setSounding(true)
      })
    }
    // A finger already down is aiming at "Sound the alarm": don't swap the button under it.
    const cancel = () => void attempt++
    tryToSound()
    // Phones suspend audio in the background, so ask again on the way back.
    document.addEventListener('visibilitychange', tryToSound)
    document.addEventListener('pointerdown', cancel, true)
    return () => {
      cancel()
      document.removeEventListener('visibilitychange', tryToSound)
      document.removeEventListener('pointerdown', cancel, true)
    }
  }, [enabled])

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
    <div className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-abyss/70 p-6">
      {screenFlash && <div className="ax-sos-flash" aria-hidden="true" />}
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sos-alarm-title"
        className="relative flex w-full max-w-xs flex-col items-center gap-4 rounded-panel border border-alert/60 bg-deep p-5 text-center text-white shadow-xl"
      >
        <span className="grid size-12 place-items-center rounded-full bg-alert text-abyss">
          <Siren className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 id="sos-alarm-title" className="text-xl font-semibold break-words">
            {first.senderName} needs help
          </h2>
          <p className="mt-1 text-sm">
            SOS to {circle}
            {ids.length > 1 && ` (and ${ids.length - 1} more)`}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2">
        {enabled && sounding ? (
          <button
            type="button"
            onClick={() => {
              silence(ids)
              respond()
            }}
            className="min-h-12 rounded-ctl bg-alert font-semibold text-abyss"
          >
            Silence
          </button>
        ) : enabled ? (
          <button type="button" onClick={sound} className="min-h-12 rounded-ctl bg-alert font-semibold text-abyss">
            Sound the alarm
          </button>
        ) : null}
        <button type="button" onClick={respond} className="min-h-11 rounded-ctl border border-current text-sm font-medium">
          View and respond
        </button>
        </div>
      </div>
    </div>
  )
}
