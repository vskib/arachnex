import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface BackgroundSharing {
  /** By user id. A choice about this phone, so it stays on the phone. */
  enabled: Record<string, boolean>
  set: (userId: string, on: boolean) => void
}

export const useBackgroundSharing = create<BackgroundSharing>()(
  persist(
    (set) => ({
      enabled: {},
      set: (userId, on) => set((s) => ({ enabled: { ...s.enabled, [userId]: on } })),
    }),
    { name: 'arachnex.background-sharing' },
  ),
)
