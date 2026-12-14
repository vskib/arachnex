import { Logo } from '@/components/brand/Logo'
import { NotificationCenter } from '@/components/alerts/NotificationCenter'
import { CircleSelector } from '@/components/circle/CircleSelector'
import { TrackingStatus } from '@/components/map/TrackingStatus'
import { useMySharing } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'

/** Compact mobile header: brand on the left, circle switcher on the right. */
export function MobileHeader() {
  const { data: sharing } = useMySharing()
  const now = useNow(30_000)
  return (
    <header className="z-30 shrink-0 border-b border-line bg-abyss pt-[max(env(safe-area-inset-top),var(--native-safe-top,0px))]">
      <div className="flex h-13 items-center justify-between gap-3 px-4">
        <span className="flex items-center gap-2.5">
          <Logo size={22} />
          {sharing && Object.keys(sharing).length > 0 && (
            <TrackingStatus modes={Object.values(sharing)} now={now} compact iconOnly />
          )}
        </span>
        <span className="-mr-2.5 flex items-center gap-1">
          <CircleSelector compact />
          <NotificationCenter />
        </span>
      </div>
    </header>
  )
}
