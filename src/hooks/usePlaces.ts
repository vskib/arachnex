import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { circleKeys } from './useCircle'
import { addPlace, listPlaceAlerts, listPlaces, removePlace, setPlaceAlerts } from '@/services/place'

export const placeKeys = {
  all: ['places'] as const,
  circle: (circleId: string) => ['places', circleId] as const,
  alerts: ['place-alerts'] as const,
}

export function usePlaces(circleId: string | undefined) {
  return useQuery({
    queryKey: placeKeys.circle(circleId ?? ''),
    queryFn: () => listPlaces(circleId!),
    enabled: Boolean(circleId),
  })
}

/** Latest arrivals and departures in every circle the user is in. */
export function usePlaceAlerts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: [...placeKeys.alerts, user?.id],
    queryFn: listPlaceAlerts,
    enabled: Boolean(user),
    // Safety net behind realtime, which also can't say when one was erased.
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
  })
}

function usePlaceMutation<V>(mutationFn: (v: V) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => mutationFn(v),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: placeKeys.all }),
        qc.invalidateQueries({ queryKey: placeKeys.alerts }),
        qc.invalidateQueries({ queryKey: ['activity'] }),
      ]),
  })
}

export const useAddPlace = () => usePlaceMutation(addPlace)
export const useRemovePlace = () => usePlaceMutation(removePlace)

export function useSetPlaceAlerts(circleId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (on: boolean) => setPlaceAlerts(circleId, on),
    onSettled: () => qc.invalidateQueries({ queryKey: circleKeys.members(circleId) }),
  })
}
