import { Activity, Radar, Siren, UserRound, UsersRound, type IconType } from '@/components/ui/icons'

export interface NavItem {
  to: string
  label: string
  icon: IconType
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Tracker', icon: Radar },
  { to: '/circle', label: 'My circle', icon: UsersRound },
  { to: '/sos', label: 'SOS', icon: Siren },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/profile', label: 'Profile', icon: UserRound },
]
