import { create } from 'zustand'

const KEY = 'arx-accessibility'

export type TextSize = 'default' | 'large' | 'xl'

interface Preferences {
  textSize: TextSize
  highContrast: boolean
  reduceMotion: boolean
  /** The red pulse around the screen while someone's SOS waits for me. */
  screenFlash: boolean
}

interface AccessibilityState extends Preferences {
  update: (change: Partial<Preferences>) => void
}

const DEFAULTS: Preferences = { textSize: 'default', highContrast: false, reduceMotion: false, screenFlash: true }

function read(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Preferences> | null
    return {
      textSize: saved?.textSize === 'large' || saved?.textSize === 'xl' ? saved.textSize : 'default',
      highContrast: saved?.highContrast === true,
      reduceMotion: saved?.reduceMotion === true,
      screenFlash: saved?.screenFlash !== false,
    }
  } catch {
    return DEFAULTS
  }
}

/** index.css does the rest, from these attributes. */
function apply(p: Preferences) {
  const root = document.documentElement.dataset
  root.textSize = p.textSize
  root.contrast = p.highContrast ? 'high' : 'normal'
  root.motion = p.reduceMotion ? 'reduce' : 'system'
}

/** Kept on this device, for every account on it. */
export const useAccessibilityStore = create<AccessibilityState>()((set, get) => ({
  ...read(),
  update: (change) => {
    set(change)
    const { textSize, highContrast, reduceMotion, screenFlash } = get()
    const next = { textSize, highContrast, reduceMotion, screenFlash }
    localStorage.setItem(KEY, JSON.stringify(next))
    apply(next)
  },
}))

apply(useAccessibilityStore.getState())
