import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLatestAnnouncement } from '@/hooks/useAnnouncements'
import type { DeveloperAnnouncement } from '@/services/announcements'
import {
  checkNativeAppUpdate,
  dismissAppUpdate,
  isDeveloperAnnouncementRead,
  markDeveloperAnnouncementRead,
  notifyNativeAppUpdate,
  onNativeAppUpdateTap,
  type AppUpdate,
} from '@/services/appUpdate'

interface AppUpdateContextValue {
  nativeUpdate: AppUpdate | null
  developerAnnouncement: DeveloperAnnouncement | null
  dismissNativeUpdate: () => void
  markAnnouncementRead: () => void
  announcementUnread: boolean
}

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null)

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [nativeUpdate, setNativeUpdate] = useState<AppUpdate | null>(null)
  // From the database once signed in. Its push already reached phones that
  // have notifications on, so nothing is raised on the device here.
  const developerAnnouncement = useLatestAnnouncement().data ?? null
  const [readNow, setReadNow] = useState<string | null>(null)
  const announcementUnread =
    developerAnnouncement !== null &&
    readNow !== developerAnnouncement.id &&
    !isDeveloperAnnouncementRead(developerAnnouncement.id)

  useEffect(() => {
    const stopUpdateTap = onNativeAppUpdateTap()

    void checkNativeAppUpdate().then((update) => {
      setNativeUpdate(update)
      if (update) {
        void notifyNativeAppUpdate(update).catch((error: unknown) =>
          console.error('[app-update] notification failed', error),
        )
      }
    })

    return stopUpdateTap
  }, [])

  const value = useMemo<AppUpdateContextValue>(() => ({
    nativeUpdate,
    developerAnnouncement,
    dismissNativeUpdate: () => {
      if (!nativeUpdate) return
      dismissAppUpdate(nativeUpdate.version)
      setNativeUpdate(null)
    },
    markAnnouncementRead: () => {
      if (!developerAnnouncement) return
      markDeveloperAnnouncementRead(developerAnnouncement.id)
      setReadNow(developerAnnouncement.id)
    },
    announcementUnread,
  }), [nativeUpdate, developerAnnouncement, announcementUnread])

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>
}

export function useAppUpdate() {
  const context = useContext(AppUpdateContext)
  if (!context) throw new Error('useAppUpdate must be used inside AppUpdateProvider')
  return context
}
