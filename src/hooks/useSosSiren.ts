import { useEffect } from 'react'
import { useAuth } from './useAuth'
import { useOpenAlerts } from './useAlerts'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'

/** The open alerts waiting for me: someone else's, not acknowledged by me and not silenced. */
export function useUnansweredAlertIds(): string[] {
  const { user } = useAuth()
  const { data: alerts } = useOpenAlerts()
  const silenced = useSirenStore((s) => s.silenced)
  if (!user || !alerts) return []
  return alerts
    .filter((a) => a.senderId !== user.id && !a.acknowledgments.some((k) => k.userId === user.id))
    .filter((a) => !silenced.includes(a.id))
    .map((a) => a.id)
}

/** The ones that should be making noise. None while the sound is off. */
export function useRingingAlertIds(): string[] {
  const enabled = useSirenStore((s) => s.enabled)
  const ids = useUnansweredAlertIds()
  return enabled ? ids : []
}

/** Mounted once in the signed-in layout. */
export function useSosSiren() {
  const unlocked = useSirenStore((s) => s.unlocked)
  const ringing = useRingingAlertIds().length > 0

  useEffect(() => {
    // On every tap, not just the first: phones suspend audio in the background.
    const unlock = () => {
      if (siren.unlock() && !useSirenStore.getState().unlocked) useSirenStore.getState().setUnlocked()
    }
    const events = ['pointerdown', 'keydown', 'touchend'] as const
    for (const e of events) document.addEventListener(e, unlock, true)
    return () => {
      for (const e of events) document.removeEventListener(e, unlock, true)
    }
  }, [])

  useEffect(() => {
    if (!ringing || !unlocked) return
    siren.start()
    return () => siren.stop()
  }, [ringing, unlocked])
}
