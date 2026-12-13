import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    // By default TanStack Query parks mutations while offline and sends them
    // on reconnect. Here that would leave an SOS looking "sending" and then
    // fire it much later, so fail straight away and tell the user instead.
    mutations: { networkMode: 'always' },
  },
})
