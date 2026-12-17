import { create } from 'zustand'
import { queryClient } from '@/services/queryClient'
import { saveRide, type NewRide } from '@/services/ride'

interface Job {
  status: 'sending' | 'failed'
  /** What still has to get through. */
  ride: NewRide
  error?: unknown
}

interface RideUploads {
  jobs: Record<string, Job>
  send: (threadId: string, ride: NewRide) => Promise<void>
  retry: (threadId: string) => Promise<void>
}

/**
 * Ride details on their way to the server, by thread. Outside any component:
 * the form that started an upload is gone as soon as the thread is tied.
 */
export const useRideUploads = create<RideUploads>()((set, get) => {
  const put = (threadId: string, job: Job | null) =>
    set((s) => {
      const jobs = { ...s.jobs }
      if (job) jobs[threadId] = job
      else delete jobs[threadId]
      return { jobs }
    })

  const send = async (threadId: string, ride: NewRide) => {
    put(threadId, { status: 'sending', ride })
    let left = ride.files
    try {
      await saveRide(threadId, ride, (done) => {
        left = left.filter((f) => f !== done)
      })
      put(threadId, null)
    } catch (error) {
      put(threadId, { status: 'failed', ride: { ...ride, files: left }, error })
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['rides'] })
    }
  }

  return {
    jobs: {},
    send,
    retry: async (threadId) => {
      const job = get().jobs[threadId]
      if (job?.status === 'failed') await send(threadId, job.ride)
    },
  }
})
