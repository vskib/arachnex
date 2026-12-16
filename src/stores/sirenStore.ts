import { create } from 'zustand'

const KEY = 'arx-sos-sound'

interface SirenState {
  /** The "SOS sound" switch, kept on this device. */
  enabled: boolean
  /** Whether the person has touched the page yet, so sound is allowed. */
  unlocked: boolean
  /** Alerts whose siren was silenced. A new alert still rings. */
  silenced: string[]
  setEnabled: (enabled: boolean) => void
  setUnlocked: () => void
  silence: (ids: string[]) => void
}

export const useSirenStore = create<SirenState>()((set) => ({
  enabled: localStorage.getItem(KEY) !== 'off',
  unlocked: false,
  silenced: [],
  setEnabled: (enabled) => {
    localStorage.setItem(KEY, enabled ? 'on' : 'off')
    set({ enabled })
  },
  setUnlocked: () => set({ unlocked: true }),
  silence: (ids) => set((s) => ({ silenced: [...new Set([...s.silenced, ...ids])] })),
}))
