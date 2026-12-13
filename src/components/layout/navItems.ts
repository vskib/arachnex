import { Activity, Radar, Siren, UserRound, UsersRound, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Tracker', icon: Radar },
  { to: '/circle', label: 'My circle', icon: UsersRound },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/sos', label: 'SOS', icon: Siren },
  { to: '/profile', label: 'Profile', icon: UserRound },
]
