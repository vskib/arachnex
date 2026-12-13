import { useSyncExternalStore } from 'react'

function mediaHook(query: string) {
  const subscribe = (onChange: () => void) => {
    const mql = window.matchMedia?.(query)
    mql?.addEventListener('change', onChange)
    return () => mql?.removeEventListener('change', onChange)
  }
  const matches = () => window.matchMedia?.(query).matches ?? true
  return () => useSyncExternalStore(subscribe, matches)
}

/** Tailwind's md: the sidebar replaces the tab bar. */
export const useIsDesktop = mediaHook('(min-width: 768px)')

/** Tailwind's lg: room for the map between the sidebar and a member panel. */
export const useIsWide = mediaHook('(min-width: 1024px)')
