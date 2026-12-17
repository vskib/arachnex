import { Bone } from '@/components/ui/Skeleton'
import { NavLink } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { Avatar } from '@/components/ui/Avatar'
import { useProfile } from '@/hooks/useAuth'
import { CircleSelector } from '@/components/circle/CircleSelector'
import { TrackingStatus } from '@/components/map/TrackingStatus'
import { useMySharing } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { NAV_ITEMS } from './navItems'

/** Desktop navigation rail (md and up). */
export function Sidebar() {
  const { data: profile } = useProfile()
  const { data: sharing } = useMySharing()
  const now = useNow(30_000)

  return (
    <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-deep md:flex">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Logo size={26} />
      </div>

      <nav aria-label="Main" className="flex flex-col gap-0.5 px-3 pt-2">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            data-tour={`nav:${to}`}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex min-h-11 items-center gap-3 rounded-ctl px-3 text-sm transition ${
                to === '/sos'
                  ? `bg-alert font-semibold text-abyss hover:brightness-110 ${isActive ? 'ring-2 ring-white' : ''}`
                  : isActive
                    ? 'bg-panel text-white before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-white'
                    : 'text-silver hover:bg-panel/60 hover:text-white'
              }`
            }
          >
            <Icon className="size-4.5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      <section aria-label="Current circle" className="mt-6 border-t border-line px-5 pt-4">
        <CircleSelector />
        {sharing && Object.keys(sharing).length > 0 && (
          <div className="mt-3">
            <TrackingStatus modes={Object.values(sharing)} now={now} compact />
          </div>
        )}
      </section>

      <NavLink
        to="/profile"
        className="mt-auto flex items-center gap-3 border-t border-line px-5 py-4 hover:bg-panel/60"
      >
        <Avatar name={profile?.display_name ?? '?'} url={profile?.avatar_url} frame={profile?.avatar_frame} size={34} />
        <span className="min-w-0">
          <span className="block truncate text-sm text-white">{profile?.display_name ?? <Bone className="my-0.5 h-4 w-24" />}</span>
          <span className="block truncate text-xs text-silver">
            {profile ? `@${profile.username}` : ' '}
          </span>
        </span>
      </NavLink>
    </aside>
  )
}
