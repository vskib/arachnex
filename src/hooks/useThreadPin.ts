import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './useAuth'
import { hasThreadPin, setThreadPin, type PinChange } from '@/services/threadPin'

export function useHasThreadPin() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['thread-pin', user?.id], queryFn: hasThreadPin, enabled: Boolean(user) })
}

export function useSetThreadPin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (change: PinChange) => setThreadPin(change),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['thread-pin'] }),
  })
}
