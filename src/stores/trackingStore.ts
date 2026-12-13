import { create } from 'zustand'
import type { TrackerState } from '@/services/location'

/** Mirror of this device's LocationTracker state for the UI. Not persisted. */
interface TrackingStore extends TrackerState {
  setState: (s: Partial<TrackerState>) => void
  reset: () => void
}

const INITIAL: TrackerState = { status: 'idle', lastFix: null, lastSentAt: null, message: null }

export const useTrackingStore = create<TrackingStore>((set) => ({
  ...INITIAL,
  setState: (s) => set(s),
  reset: () => set(INITIAL),
}))
