import { useUnansweredAlertIds } from '@/hooks/useSosSiren'

/**
 * Red light around the screen while someone's SOS waits for me, for phones
 * that are muted or can't vibrate. A slow pulse on purpose: flashing faster
 * than three times a second can trigger seizures.
 */
export function SosFlash() {
  if (useUnansweredAlertIds().length === 0) return null
  return <div className="ax-sos-flash" data-testid="sos-flash" aria-hidden="true" />
}
