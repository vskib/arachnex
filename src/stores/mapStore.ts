import { create } from 'zustand'

interface MapState {
  /** Member selected on the map / in the panel (per session, not persisted). */
  selectedUserId: string | null
  select: (userId: string | null) => void
  reset: () => void
}

export const useMapStore = create<MapState>((set) => ({
  selectedUserId: null,
  select: (selectedUserId) => set({ selectedUserId }),
  reset: () => set({ selectedUserId: null }),
}))
