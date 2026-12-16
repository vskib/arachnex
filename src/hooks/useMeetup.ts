import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelMeetup, createMeetup, getMeetup, respondMeetup, setMeetupLate } from '@/services/meetup'

export function useMeetup(circleId: string) {
  return useQuery({
    queryKey: ['meetup', circleId],
    queryFn: () => getMeetup(circleId),
    // Answers and arrivals are polled: seconds don't matter here.
    refetchInterval: 15_000,
  })
}

function useMeetupMutation<V>(mutationFn: (v: V) => Promise<void>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => mutationFn(v),
    onSettled: () => qc.invalidateQueries({ queryKey: ['meetup'] }),
  })
}

export const useCreateMeetup = () => useMeetupMutation(createMeetup)
export const useRespondMeetup = (id: string) => useMeetupMutation((status: Parameters<typeof respondMeetup>[1]) => respondMeetup(id, status))
export const useSetMeetupLate = (id: string) => useMeetupMutation((minutes: number | null) => setMeetupLate(id, minutes))
export const useCancelMeetup = () => useMeetupMutation(cancelMeetup)
