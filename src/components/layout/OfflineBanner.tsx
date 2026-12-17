import { WifiOff } from '@/components/ui/icons'
import { useOnline } from '@/hooks/useOnline'

export function OfflineBanner() {
  if (useOnline()) return null
  return (
    <p role="status" className="flex items-center gap-3 border-b border-line-strong bg-panel px-4 py-2 text-sm md:px-6">
      <WifiOff className="size-4 shrink-0 text-silver" aria-hidden="true" />
      You’re offline. Showing what was last saved on this device. SOS alerts can’t be sent or received.
    </p>
  )
}
