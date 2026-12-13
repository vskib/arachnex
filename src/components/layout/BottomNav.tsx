import { NavLink } from 'react-router'
import { NAV_ITEMS } from './navItems'

/** Mobile tab bar: thumb-reachable, 56px targets, respects the home indicator. */
export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-deep/95 backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] ${
                  isActive ? (label === 'SOS' ? 'text-alert' : 'text-cyan') : 'text-silver'
                }`
              }
            >
              <Icon className="size-5" aria-hidden="true" />
              {label === 'My circle' ? 'Circle' : label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
