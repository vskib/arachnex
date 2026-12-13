import { NotificationCenter } from '@/components/alerts/NotificationCenter'
import { MemberSearch } from './MemberSearch'
import { ProfileMenu } from './ProfileMenu'

/** Desktop only; phones get the bell in MobileHeader and Profile in the tab bar. */
export function TopBar() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-abyss px-6">
      <MemberSearch />
      <div className="flex items-center gap-1">
        <NotificationCenter />
        <ProfileMenu />
      </div>
    </header>
  )
}
