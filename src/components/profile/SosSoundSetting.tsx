import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import { Toggle } from '@/components/ui/Toggle'
import { useRingingAlertIds } from '@/hooks/useSosSiren'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'

const TEST_MS = 2200

/** Switch for the SOS siren on this device, with a way to hear it safely. */
export function SosSoundSetting() {
  const enabled = useSirenStore((s) => s.enabled)
  const setEnabled = useSirenStore((s) => s.setEnabled)
  const ringing = useRingingAlertIds().length > 0
  const real = useRef(ringing)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    real.current = ringing
  }, [ringing])
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      if (!real.current) siren.stop()
    },
    [],
  )

  const test = () => {
    if (!siren.unlock()) return
    siren.start()
    window.clearTimeout(timer.current)
    // Never cut off a real SOS that's ringing.
    timer.current = window.setTimeout(() => {
      if (!real.current) siren.stop()
    }, TEST_MS)
  }

  return (
    <div className="border-b border-line">
      <Toggle
        label="SOS sound and vibration"
        hint="An alarm when someone in your circle sends an SOS, while ARACHNEX is open on this device. Your phone’s silent mode or volume can mute it. Vibration works on Android; iPhone doesn’t allow it."
        checked={enabled}
        onChange={setEnabled}
      />
      <Button variant="secondary" className="mb-3" onClick={test}>
        Test the alarm
      </Button>
    </div>
  )
}
