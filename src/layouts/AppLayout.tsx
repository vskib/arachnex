import { Outlet, useLocation } from 'react-router'
import { CornerWeb } from '@/components/brand/webs'
import { Sidebar } from '@/components/layout/Sidebar'
import { BottomNav } from '@/components/layout/BottomNav'
import { MobileHeader } from '@/components/layout/MobileHeader'
import { OfflineBanner } from '@/components/layout/OfflineBanner'
import { TopBar } from '@/components/layout/TopBar'
import { SosAlarm } from '@/components/alerts/SosAlarm'
import { SosBanner } from '@/components/alerts/SosBanner'
import { SosFlash } from '@/components/alerts/SosFlash'
import { PlaceToast } from '@/components/place/PlaceToast'
import { ThreadBanner } from '@/components/thread/ThreadBanner'
import { useAlertRuntime } from '@/hooks/useAlerts'
import { useSosSiren } from '@/hooks/useSosSiren'
import { useMyCircles } from '@/hooks/useCircle'
import { useIsDesktop } from '@/hooks/useIsDesktop'
import { useLocationRuntime } from '@/hooks/useLocation'
import { usePushRuntime } from '@/hooks/usePush'
import { useFeedRealtime } from '@/hooks/useRealtime'
import { useThreadRuntime } from '@/hooks/useThreads'
import { FirstTimeTutorial } from '@/components/layout/FirstTimeTutorial'

/**
 * Desktop: sidebar | top bar + content (the Tracker adds its own right panel).
 * Mobile: compact header, full-height content, floating tab bar over it.
 */
export function AppLayout() {
  useLocationRuntime()
  useAlertRuntime()
  useSosSiren()
  useThreadRuntime()
  usePushRuntime()
  const { data: circles } = useMyCircles()
  useFeedRealtime(circles?.map((c) => c.id) ?? [])
  const desktop = useIsDesktop()
  const onMap = useLocation().pathname === '/'

  return (
    <div className="app-shell flex">
      <FirstTimeTutorial />
      <SosFlash />
      <SosAlarm />
      <Sidebar />
      <div className={`relative flex min-w-0 flex-1 flex-col ${desktop ? '' : 'nav-float'}`}>
        {desktop ? <TopBar /> : <MobileHeader />}
        <OfflineBanner />
        <SosBanner />
        <ThreadBanner />
        <PlaceToast />
        <main className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain scroll-pb-[var(--nav-space,0px)]">
          {!onMap && <CornerWeb />}
          <div className={onMap ? 'h-full' : 'relative pb-[var(--nav-space,0px)]'}>
            <Outlet />
          </div>
        </main>
        {!desktop && <BottomNav />}
      </div>
    </div>
  )
}
