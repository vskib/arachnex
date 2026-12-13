import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface CircleState {
  /** Remembered choice only; validity is checked against the user's circles. */
  selectedCircleId: string | null
  selectCircle: (id: string | null) => void
  reset: () => void
}

export const useCircleStore = create<CircleState>()(
  persist(
    (set) => ({
      selectedCircleId: null,
      selectCircle: (selectedCircleId) => set({ selectedCircleId }),
      reset: () => set({ selectedCircleId: null }),
    }),
    { name: 'arx-selected-circle', storage: createJSONStorage(() => localStorage) },
  ),
)
