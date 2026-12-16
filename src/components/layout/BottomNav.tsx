import { NavLink } from 'react-router'
import { NAV_ITEMS } from './navItems'

/** Mobile tab bar, at the very bottom of the app shell. */
export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="tab-bar z-40 shrink-0 border-t border-line bg-deep"
    >
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
            data-tour={`nav:${to}`}
              end={to === '/'}
              className={({ isActive }) =>
                `relative flex h-13 flex-col items-center justify-center gap-1 text-[0.6875rem] ${
                  isActive
                    ? 'text-white before:absolute before:top-0 before:h-0.5 before:w-10 before:bg-thread'
                    : 'text-silver'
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
