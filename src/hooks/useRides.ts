import { useQuery } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { listRides, photoUrls } from '@/services/ride'

/**
 * Ride details for one thread, with links to its photos. Kept out of the
 * threads query: if this fails, a late thread must still show up. And out of
 * the offline cache: plates don't belong in localStorage.
 */
export function useRide(threadId: string, threadIds: string[]) {
  const { user } = useAuth()
  const ids = [...threadIds].sort()
  const rides = useQuery({
    queryKey: ['rides', user?.id, ids],
    queryFn: () => listRides(ids),
    enabled: Boolean(user) && ids.length > 0,
    refetchInterval: 30_000,
  })
  const ride = rides.data?.[threadId] ?? null
  const paths = ride?.photos ?? []
  const urls = useQuery({
    queryKey: ['ride-photos', user?.id, paths],
    queryFn: () => photoUrls(paths),
    enabled: paths.length > 0,
    // New links would make every photo load again. They last an hour.
    staleTime: 50 * 60_000,
    refetchInterval: 50 * 60_000,
  })
  return { ride, urls: urls.data ?? {} }
}
