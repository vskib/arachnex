import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw, X } from 'lucide-react'

/**
 * Shown when a new version of the app has been downloaded by the service
 * worker. The user decides when to reload, so nothing is lost mid-task.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('[pwa] service worker registration failed', error)
    },
  })

  if (!needRefresh) return null

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-panel border border-line-strong bg-panel px-4 py-3 shadow-lg md:bottom-5"
    >
      <RefreshCw className="size-4 shrink-0 text-cyan" aria-hidden="true" />
      <p className="flex-1 text-sm">A new version of ARACHNEX is ready.</p>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-ctl bg-signal px-3 py-1.5 text-sm font-medium hover:bg-signal-hover"
      >
        Reload
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        aria-label="Dismiss update notice"
        className="rounded-ctl p-1.5 text-silver hover:text-white"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
