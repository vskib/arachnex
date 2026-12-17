import { useRegisterSW } from 'virtual:pwa-register/react'
import { Megaphone, RefreshCw, X } from '@/components/ui/icons'
import { useAppUpdate } from '@/components/app/AppUpdateProvider'
import { linkLabel } from '@/services/announcements'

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

  const openLink = (link: string) => {
    markAnnouncementRead()
    window.location.assign(link)
  }

  if (developerAnnouncement) {
    return (
      <div
        role="status"
        className="fixed inset-x-3 bottom-[calc(var(--nav-bottom)+4.5rem)] z-50 mx-auto max-w-sm rounded-panel border border-line-strong bg-panel p-4 shadow-lg md:bottom-5"
      >
        <div className="flex items-start gap-3">
          <Megaphone className="mt-0.5 size-5 shrink-0 text-cyan" aria-hidden="true" />
          <p className="min-w-0 flex-1 font-medium break-words">{developerAnnouncement.title}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss announcement"
            className="-mt-1.5 -mr-1.5 rounded-ctl p-1.5 text-silver hover:text-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 max-h-[30dvh] overflow-y-auto text-sm break-words whitespace-pre-line text-silver">
          {developerAnnouncement.message}
        </p>
        {developerAnnouncement.links.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {developerAnnouncement.links.map((link, i) => (
              <button
                key={i}
                type="button"
                onClick={() => openLink(link)}
                className="min-h-10 truncate rounded-ctl bg-signal px-3 text-sm font-medium text-abyss hover:bg-signal-hover"
              >
                Open {linkLabel(link)}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(var(--nav-bottom)+4.5rem)] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-panel border border-line-strong bg-panel px-4 py-3 shadow-lg md:bottom-5"
    >
      <RefreshCw className="size-4 shrink-0 text-cyan" aria-hidden="true" />
      <p className="flex-1 text-sm">
        {nativeUpdate ? `ARACHNEX ${nativeUpdate.version} is available.` : 'A new version of ARACHNEX is ready.'}
      </p>
      <button
        type="button"
        onClick={nativeUpdate ? updateNative : () => void updateServiceWorker(true)}
        className="rounded-ctl bg-signal px-3 py-1.5 text-sm font-medium text-abyss hover:bg-signal-hover"
      >
        {nativeUpdate ? 'Download' : 'Reload'}
      </button>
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
