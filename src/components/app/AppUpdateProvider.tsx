import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  checkDeveloperAnnouncement,
  checkNativeAppUpdate,
  dismissAppUpdate,
  isDeveloperAnnouncementRead,
  markDeveloperAnnouncementRead,
  notifyDeveloperAnnouncement,
  notifyNativeAppUpdate,
  onNativeAppUpdateTap,
  type AppUpdate,
  type DeveloperAnnouncement,
} from '@/services/appUpdate'

interface AppUpdateContextValue {
  nativeUpdate: AppUpdate | null
  developerAnnouncement: DeveloperAnnouncement | null
  dismissNativeUpdate: () => void
  markAnnouncementRead: () => void
  dismissAnnouncement: () => void
  announcementUnread: boolean
}

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null)

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [nativeUpdate, setNativeUpdate] = useState<AppUpdate | null>(null)
  const [developerAnnouncement, setDeveloperAnnouncement] = useState<DeveloperAnnouncement | null>(null)
  const [announcementUnread, setAnnouncementUnread] = useState(false)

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

    void checkDeveloperAnnouncement().then((announcement) => {
      if (!announcement) return
      setDeveloperAnnouncement(announcement)
      setAnnouncementUnread(!isDeveloperAnnouncementRead(announcement.id))
      void notifyDeveloperAnnouncement(announcement).catch((error: unknown) =>
        console.error('[developer-announcement] notification failed', error),
      )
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
      setAnnouncementUnread(false)
    },
    dismissAnnouncement: () => {
      if (!developerAnnouncement) return
      markDeveloperAnnouncementRead(developerAnnouncement.id)
      setAnnouncementUnread(false)
      setDeveloperAnnouncement(null)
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
