import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw, X } from 'lucide-react'
import { useAppUpdate } from '@/components/app/AppUpdateProvider'
import { safeLink } from '@/services/announcements'

/**
 * Shown when a new version of the app has been downloaded by the service
 * worker. The user decides when to reload, so nothing is lost mid-task.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      window.setInterval(() => void registration.update(), 60 * 60 * 1000)
    },
    onRegisterError(error) {
      console.error('[pwa] service worker registration failed', error)
    },
  })
  const { nativeUpdate, developerAnnouncement: latest, announcementUnread, dismissNativeUpdate, markAnnouncementRead } =
    useAppUpdate()
  // A new announcement shows here once; afterwards it stays in the bell.
  const developerAnnouncement = announcementUnread ? latest : null
  const link = safeLink(developerAnnouncement?.url)

  if (!needRefresh && !nativeUpdate && !developerAnnouncement) return null

  const updateNative = () => {
    if (!nativeUpdate) return
    window.location.assign(nativeUpdate.downloadUrl)
  }

  const dismiss = () => {
    if (developerAnnouncement) {
      markAnnouncementRead()
      if (!needRefresh && !nativeUpdate) return
    }
    if (nativeUpdate) {
      dismissNativeUpdate()
      if (!needRefresh && developerAnnouncement) return
      return
    }
    setNeedRefresh(false)
  }

  const openDeveloperAnnouncement = () => {
    if (!link) return
    markAnnouncementRead()
    window.location.assign(link)
  }

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(max(env(safe-area-inset-bottom),var(--native-safe-bottom,0px),0.75rem)+4.5rem)] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-panel border border-line-strong bg-panel px-4 py-3 shadow-lg md:bottom-5"
    >
      <RefreshCw className="size-4 shrink-0 text-cyan" aria-hidden="true" />
      <p className="flex-1 text-sm">
        {developerAnnouncement
          ? `${developerAnnouncement.title}: ${developerAnnouncement.message}`
          : nativeUpdate
            ? `ARACHNEX ${nativeUpdate.version} is available.`
            : 'A new version of ARACHNEX is ready.'}
      </p>
      {!(developerAnnouncement && !link) && (
        <button
          type="button"
          onClick={
            developerAnnouncement
              ? openDeveloperAnnouncement
              : nativeUpdate
                ? updateNative
                : () => void updateServiceWorker(true)
          }
          className="rounded-ctl bg-signal px-3 py-1.5 text-sm font-medium text-abyss hover:bg-signal-hover"
        >
          {developerAnnouncement ? 'Open link' : nativeUpdate ? 'Download' : 'Reload'}
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss update notice"
        className="rounded-ctl p-1.5 text-silver hover:text-white"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
