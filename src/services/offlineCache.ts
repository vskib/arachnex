import { dehydrate, hydrate, type DehydratedState, type Query, type QueryClient } from '@tanstack/react-query'

/**
 * Keeps a copy of circles, members, their last locations and meet-ups on the
 * device, so the app isn't empty without internet. One copy per account,
 * dropped after 24 hours and wiped on sign-out.
 *
 * Only the queries listed here are saved. Never add SOS alerts (a saved one
 * would sound the alarm for an emergency that's over) or invitations (they
 * hold tokens).
 */
const MINE = new Set(['circles', 'my-sharing', 'profile']) // keyed by user id
const PER_CIRCLE = new Set(['circle-members', 'circle-locations', 'meetup']) // keyed by circle id

const MAX_AGE_MS = 24 * 3_600_000
const SAVE_DELAY_MS = 1000
const storageKey = (userId: string) => `arx-offline-v1-${userId}`

let open: { qc: QueryClient; userId: string; stop: () => void } | null = null

/** By the age of the data itself, so saving it again doesn't extend it. */
const fresh = (dataUpdatedAt: number) => Date.now() - dataUpdatedAt < MAX_AGE_MS

function shouldSave(qc: QueryClient, userId: string, query: Query): boolean {
  const [name, id] = query.queryKey as [string, string]
  if (query.state.data === undefined || !fresh(query.state.dataUpdatedAt)) return false
  if (MINE.has(name)) return id === userId
  if (!PER_CIRCLE.has(name)) return false
  const circles = qc.getQueryData<{ id: string }[]>(['circles', userId])
  return Boolean(circles?.some((c) => c.id === id))
}

function save(qc: QueryClient, userId: string) {
  const state = dehydrate(qc, {
    shouldDehydrateMutation: () => false,
    // A failed refetch keeps its old data; that's exactly what we want offline.
    shouldDehydrateQuery: (q) => shouldSave(qc, userId, q),
  })
  const queries = state.queries.map((q) => ({
    ...q,
    promise: undefined,
    state: { ...q.state, status: 'success' as const, fetchStatus: 'idle' as const, error: null, fetchFailureReason: null },
  }))
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify({ mutations: [], queries }))
  } catch {
    // Storage full or unavailable: the app just won't have an offline copy.
  }
}

function restore(qc: QueryClient, userId: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null') as DehydratedState | null
    if (!saved) return
    hydrate(qc, { mutations: [], queries: saved.queries.filter((q) => fresh(q.state.dataUpdatedAt)) })
  } catch {
    localStorage.removeItem(storageKey(userId))
  }
}

/** Puts this account's saved copy into the cache and keeps it up to date. */
export function openOfflineCache(qc: QueryClient, userId: string): void {
  if (open?.userId === userId && open.qc === qc) return
  closeOfflineCache()
  // The default five minutes would drop circles that aren't on screen.
  for (const name of [...MINE, ...PER_CIRCLE]) qc.setQueryDefaults([name], { gcTime: MAX_AGE_MS })
  restore(qc, userId)

  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    save(qc, userId)
  }
  const unsubscribe = qc.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') timer ??= setTimeout(flush, SAVE_DELAY_MS)
  })
  const onHidden = () => {
    if (document.visibilityState === 'hidden') flush()
  }
  document.addEventListener('visibilitychange', onHidden)
  open = {
    qc,
    userId,
    stop: () => {
      clearTimeout(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', onHidden)
    },
  }
}

/** Stops saving. Call before clearing the cache, or the empty cache is what's saved. */
export function closeOfflineCache(): void {
  open?.stop()
  open = null
}

/** For when nobody is signed in: no copy should outlive its session. */
export function wipeAllOfflineCaches(): void {
  closeOfflineCache()
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('arx-offline-')) localStorage.removeItem(key)
  } catch {
    // nothing was saved, then
  }
}

export function wipeOfflineCache(userId: string): void {
  if (open?.userId === userId) closeOfflineCache()
  try {
    localStorage.removeItem(storageKey(userId))
  } catch {
    // nothing was saved, then
  }
}
