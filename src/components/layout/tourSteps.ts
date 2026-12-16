export interface TourStep {
  title: string
  text: string
  /** CSS selector for what to light up. The first match that's on screen wins. */
  target?: string
  /** The page this step happens on; the tour goes there first. */
  path?: string
  /** Tapping the lit-up spot moves on (to the next step's page). */
  tap?: string
}

const nav = (to: string) => `[data-tour="nav:${to}"]`

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome to ARACHNEX',
    text: 'Want a quick tour? I’ll show you where everything is. It takes about a minute.',
  },
  { title: 'Tap My circle', text: 'This is where your family and friends go.', target: nav('/circle'), tap: 'My circle' },
  {
    title: 'Create or join a circle',
    text: 'Make your own private group here, or join one with a code someone sent you.',
    target: '[data-tour="circle-start"]',
    path: '/circle',
  },
  { title: 'Tap Tracker', text: 'Let’s see where your people show up.', target: nav('/'), tap: 'Tracker' },
  {
    title: 'This is your map',
    text: 'Members of your circle appear here once they turn on location sharing. Yours stays off until you turn it on.',
    target: '[data-tour="tracker"]',
    path: '/',
  },
  { title: 'Tap Activity', text: 'Check-ins and safety threads live here.', target: nav('/activity'), tap: 'Activity' },
  {
    title: 'Safety threads',
    text: 'Heading somewhere? Tie a thread with the time you expect to arrive. If you don’t let go by then, your circle is told to check on you. You’ll see it here once you’re in a circle.',
    target: '[data-tour="thread"]',
    path: '/activity',
  },
  {
    title: 'This is SOS',
    text: 'In an emergency, this alerts your circle. We won’t open it now, so nothing gets sent while you’re learning.',
    target: nav('/sos'),
  },
  { title: 'Tap Profile', text: 'Last stop: your settings.', target: nav('/profile'), tap: 'Profile' },
  {
    title: 'Turn on notifications',
    text: 'Switch these on so an SOS reaches you even when ARACHNEX is closed. The SOS alarm is under SOS alerts in Settings.',
    target: '#notifications',
    path: '/profile/notifications',
  },
  { title: 'You’re all set', text: 'If you forget anything, tap Replay tutorial in your Profile.' },
]
