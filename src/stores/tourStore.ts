import { create } from 'zustand'

/** Bumped by "Replay tutorial"; the tour starts over whenever it changes. */
export const useTourStore = create<{ run: number; replay: () => void }>()((set) => ({
  run: 0,
  replay: () => set((s) => ({ run: s.run + 1 })),
}))
