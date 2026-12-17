import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { useTourStore } from '@/stores/tourStore'
import { FirstTimeTutorial } from './FirstTimeTutorial'
import { TOUR_STEPS } from './tourSteps'

const data = vi.hoisted(() => ({ alerts: [] as object[] }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))
vi.mock('@/hooks/useAlerts', () => ({ useOpenAlerts: () => ({ data: data.alerts }) }))

const KEY = 'arx-first-time-tutorial-complete'
let root: HTMLElement

function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>
}
const ui = () => (
  <MemoryRouter initialEntries={['/']}>
    <Path />
    <a data-tour="nav:/circle" href="#circle">
      My circle
    </a>
    <FirstTimeTutorial />
  </MemoryRouter>
)
const show = () => render(ui(), { container: root })
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const title = () => screen.getByRole('dialog').querySelector('h2')?.textContent
/** Press Next until the step with this title is showing. */
const goTo = (wanted: string) => {
  for (let i = 0; title() !== wanted; i++) {
    if (i > TOUR_STEPS.length) throw new Error(`never reached “${wanted}”`)
    fireEvent.click(screen.getByRole('button', { name: /^(Next|Show me around)$/ }))
  }
}

beforeEach(() => {
  localStorage.clear()
  data.alerts = []
  useTourStore.setState({ run: 0 })
  root = document.createElement('div')
  root.id = 'root'
  document.body.appendChild(root)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 500, 80, 48))
})
afterEach(() => {
  root.remove()
  vi.restoreAllMocks()
})

describe('FirstTimeTutorial', () => {
  it('greets a new user and can be skipped', () => {
    show()
    expect(title()).toBe('Welcome to ARACHNEX')
    click('Skip')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem(KEY)).toBe('true')
  })

  it('stays closed for someone who already finished it', () => {
    localStorage.setItem(KEY, 'true')
    show()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('points at the real button, and tapping there opens that page', () => {
    show()
    click('Show me around')
    expect(title()).toBe('Tap My circle')
    expect(screen.getByTestId('tour-spotlight')).toBeInTheDocument()
    click('Tap here: My circle')
    expect(screen.getByTestId('path')).toHaveTextContent('/circle')
    expect(title()).toBe('Create or join a circle')
  })

  it('still shows the step when its button is not on screen', () => {
    show()
    goTo('Tap Tracker')
    expect(screen.queryByTestId('tour-spotlight')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
  })

  it('goes back, including to the right page', () => {
    show()
    goTo('Invite your people')
    click('Back')
    expect(title()).toBe('Create or join a circle')
    expect(screen.getByTestId('path')).toHaveTextContent('/circle')
  })

  it('never offers to open SOS', () => {
    show()
    goTo('This is SOS')
    expect(screen.queryByRole('button', { name: /Tap here/ })).not.toBeInTheDocument()
  })

  it('finishes after the last step', () => {
    show()
    goTo('You’re all set')
    click('Done')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem(KEY)).toBe('true')
  })

  it.each([
    ['Know when they get home', '/circle', 'places'],
    ['Meet up in one spot', '/', 'meetup'],
    ['One tap to say you’re okay', '/activity', 'checkin'],
  ])('animates “%s” on %s', (step, path, art) => {
    show()
    goTo(step)
    expect(screen.getByTestId('path').textContent).toBe(path)
    expect(screen.getByTestId(`tour-art-${art}`).querySelector('circle, rect, path')).not.toBeNull()
  })

  it('shows a still picture when motion is reduced', () => {
    const frames = vi.spyOn(window, 'requestAnimationFrame')
    document.documentElement.dataset.motion = 'reduce'
    try {
      show()
      goTo('One tap to say you’re okay')
      expect(screen.getByTestId('tour-art-checkin')).toHaveTextContent('Sent')
      expect(frames).not.toHaveBeenCalled()
    } finally {
      delete document.documentElement.dataset.motion
    }
  })

  it('has no step that makes SOS tappable', () => {
    for (const s of TOUR_STEPS) if (s.target?.includes('/sos')) expect(s.tap).toBeUndefined()
  })

  it('never puts an animated card over a spotlighted control', () => {
    for (const s of TOUR_STEPS) if (s.art) expect(s.target).toBeUndefined()
  })

  it('closes on Escape', () => {
    show()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('makes the app underneath unpressable, and releases it afterwards', () => {
    show()
    expect(root).toHaveAttribute('inert')
    expect(root).not.toContainElement(screen.getByRole('dialog'))
    click('Skip')
    expect(root).not.toHaveAttribute('inert')
  })

  it('gets out of the way for a real SOS from someone else', () => {
    const { rerender } = show()
    data.alerts = [{ id: 'a1', senderId: 'ben', acknowledgments: [] }]
    rerender(ui())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(root).not.toHaveAttribute('inert')
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('can be replayed after it was finished', () => {
    localStorage.setItem(KEY, 'true')
    show()
    act(() => useTourStore.getState().replay())
    expect(title()).toBe('Welcome to ARACHNEX')
  })
})
