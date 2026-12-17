export interface BatteryReading {
  /** Whole percent, 0 to 100. */
  pct: number
  charging: boolean
}

type BatteryNavigator = { getBattery?: () => Promise<{ level: number; charging: boolean }> }

/**
 * This device's battery, or null where the browser won't say (Safari,
 * Firefox), and while the app is off screen: there getBattery() can stay
 * unanswered and timers stop running, so not even the timeout would fire.
 * Never throws or hangs: a location send waits on it.
 */
export async function readBattery(nav: unknown = navigator, timeoutMs = 1000): Promise<BatteryReading | null> {
  const n = nav as BatteryNavigator
  if (typeof n.getBattery !== 'function' || document.visibilityState === 'hidden') return null
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const b = await Promise.race([
      n.getBattery(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs)
      }),
    ])
    if (!b || !Number.isFinite(b.level)) return null
    return { pct: Math.round(Math.min(1, Math.max(0, b.level)) * 100), charging: Boolean(b.charging) }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
