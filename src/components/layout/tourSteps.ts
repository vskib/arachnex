import type { TourArt } from './tourScenes'

export interface TourStep {
  title: string
  text: string
  /** CSS selector for what to light up. The first match that's on screen wins. */
  target?: string
  /** The page this step happens on; the tour goes there first. */
  path?: string
  /** Tapping the lit-up spot moves on (to the next step's page). */
  tap?: string
  /** An animation at the top of the card. Not with a target: the card is too tall to sit beside one. */
  art?: TourArt
}

const nav = (to: string) => `[data-tour="nav:${to}"]`

/** Setting up from nothing, page by page. Targets that need a circle may not exist yet, so the text stands on its own. */
export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome to ARACHNEX',
    text: 'Want to set things up together? I’ll show you where everything is, start to finish. It takes about two minutes.',
  },

  { title: 'Tap My circle', text: 'First we need your people. This is where your family and friends go.', target: nav('/circle'), tap: 'My circle' },
  {
    title: 'Create or join a circle',
    text: 'Make your own private group here, or join one with a code someone sent you.',
    target: '[data-tour="circle-start"]',
    path: '/circle',
  },
  {
    title: 'Invite your people',
    text: 'Once you have a circle, open Invite someone to get a link or a code to send them. Owners and admins can invite.',
    target: '[data-tour="invite"]',
    path: '/circle',
  },
  {
    title: 'Turn on your location',
    text: 'It’s off until you say so, and you choose for each circle. Open My location in this circle to turn it on, pause it or stop it.',
    target: '[data-tour="sharing"]',
    path: '/circle',
  },
  {
    title: 'Know when they get home',
    text: 'Save places like Home or School, under Places in your circle. When someone who turned on announcements arrives, your circle is told, so nobody has to text “here na”.',
    path: '/circle',
    art: 'places',
  },

  { title: 'Tap Tracker', text: 'Next, let’s see where your people show up.', target: nav('/'), tap: 'Tracker' },
  {
    title: 'This is your map',
    text: 'Members of your circle appear here once they turn on location sharing. Tap someone to find them.',
    target: '[data-tour="tracker"]',
    path: '/',
  },
  {
    title: 'Meet up in one spot',
    text: 'From the map, drop a pin and pick a time. Everyone says if they’re going, and you can watch them make their way there.',
    path: '/',
    art: 'meetup',
  },

  { title: 'Tap Activity', text: 'Check-ins and safety threads live here.', target: nav('/activity'), tap: 'Activity' },
  {
    title: 'Safety threads',
    text: 'Heading somewhere? Tie a thread with the time you expect to arrive. If you don’t let go by then, your circle is told to check on you. You’ll see it here once you’re in a circle.',
    target: '[data-tour="thread"]',
    path: '/activity',
  },
  {
    title: 'One tap to say you’re okay',
    text: 'No need to type. Open Check in, tap one, and your whole circle sees it in Activity.',
    path: '/activity',
    art: 'checkin',
  },

  {
    title: 'This is SOS',
    text: 'In an emergency, this alerts your circle. We won’t open it now, so nothing gets sent while you’re learning.',
    target: nav('/sos'),
  },

  { title: 'Tap Profile', text: 'Last part: making it yours.', target: nav('/profile'), tap: 'Profile' },
  {
    title: 'Add your name and photo',
    text: 'This is how your circle sees you on the map, so pick something they’ll recognize at a glance.',
    target: '[data-tour="profile-edit"]',
    path: '/profile/me',
  },
  {
    title: 'Turn on notifications',
    text: 'Switch these on so an SOS reaches you even when ARACHNEX is closed. The SOS alarm is under SOS alerts in Settings.',
    target: '#notifications',
    path: '/profile/notifications',
  },

  { title: 'You’re all set', text: 'If you forget anything, tap Replay tutorial in your Profile.' },
]
