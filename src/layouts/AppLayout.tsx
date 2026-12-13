import { Outlet } from 'react-router'
import { Sidebar } from '@/components/layout/Sidebar'
import { BottomNav } from '@/components/layout/BottomNav'
import { MobileHeader } from '@/components/layout/MobileHeader'
import { OfflineBanner } from '@/components/layout/OfflineBanner'
import { TopBar } from '@/components/layout/TopBar'
import { SosBanner } from '@/components/alerts/SosBanner'
import { useAlertRuntime } from '@/hooks/useAlerts'
import { useMyCircles } from '@/hooks/useCircle'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { useLocationRuntime } from '@/hooks/useLocation'
import { useFeedRealtime } from '@/hooks/useRealtime'

/**
 * Desktop: sidebar | top bar + content (the Tracker adds its own right panel).
 * Mobile: compact header, full-height content, bottom tab bar.
 */
export function AppLayout() {
  useLocationRuntime()
  useAlertRuntime()
  const { data: circles } = useMyCircles()
  useFeedRealtime(circles?.map((c) => c.id) ?? [])
  const desktop = useIsDesktop()

  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {desktop ? <TopBar /> : <MobileHeader />}
        <OfflineBanner />
        <SosBanner />
        <main className="min-h-0 flex-1 overflow-y-auto pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
