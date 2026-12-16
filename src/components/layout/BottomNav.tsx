import { NavLink } from 'react-router'
import { NAV_ITEMS } from './navItems'

/** Mobile tab bar: a pill floating over the content. `.nav-float` reserves its space. */
export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="tab-bar pointer-events-none absolute inset-x-0 bottom-0 z-40"
    >
      <ul className="pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-full border border-line-strong bg-deep/90 p-1 shadow-[0_8px_24px_rgb(0_0_0/0.55)] backdrop-blur-md">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
            data-tour={`nav:${to}`}
              end={to === '/'}
              className={({ isActive }) =>
                to === '/sos'
                  ? `flex h-13 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] font-semibold text-abyss relative isolate before:absolute before:inset-x-1.5 before:inset-y-1 before:-z-10 before:rounded-full before:bg-alert ${
                      isActive ? 'before:ring-2 before:ring-white' : ''
                    }`
                  : `flex h-13 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] transition-colors ${
                      isActive
                        ? 'bg-white/10 text-white'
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
