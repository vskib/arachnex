import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'
import { useSosSiren } from '@/hooks/useSosSiren'
import { SosAlarm } from './SosAlarm'

vi.mock('@/services/siren', () => ({
  siren: { unlock: vi.fn(() => true), start: vi.fn(), stop: vi.fn(), nudge: vi.fn(), ready: vi.fn(() => false), autoplay: vi.fn(async () => false) },
}))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))
vi.mock('@/hooks/useCircle', () => ({ useMyCircles: () => ({ data: [{ id: 'c1', name: 'Family' }] }) }))
const data = vi.hoisted(() => ({ alerts: [] as object[] }))
vi.mock('@/hooks/useAlerts', () => ({ useOpenAlerts: () => ({ data: data.alerts }) }))

const sos = (id: string, senderId = 'ben', ackBy: string[] = []) => ({
  id,
  senderId,
  senderName: 'Ben',
  circleId: 'c1',
  createdAt: new Date().toISOString(),
  acknowledgments: ackBy.map((userId) => ({ userId })),
})

function Harness() {
  useSosSiren()
  return (
    <>
      <SosAlarm />
      <output data-testid="path">{useLocation().pathname}</output>
    </>
  )
}
const ui = () => (
  <MemoryRouter>
    <Harness />
  </MemoryRouter>
)
const alarm = () => screen.queryByRole('alertdialog')
const button = (name: string) => screen.queryByRole('button', { name })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(siren.ready).mockReturnValue(false)
  vi.mocked(siren.autoplay).mockResolvedValue(false)
  localStorage.clear()
  useSirenStore.setState({ enabled: true, unlocked: false, silenced: [] })
  data.alerts = [sos('a1')]
})

describe('full-screen SOS alarm', () => {
  it('opens with who sent it, to which circle', () => {
    render(ui())
    expect(alarm()).toHaveTextContent('Ben')
    expect(alarm()).toHaveTextContent('Family')
  })

  it('starts the alarm from the big button, and the same tap doesn’t silence it', () => {
    render(ui())
    const big = screen.getByRole('button', { name: 'Sound the alarm' })
    act(() => void fireEvent.pointerDown(big))
    expect(button('Silence')).not.toBeInTheDocument()
    fireEvent.click(big)
    expect(siren.start).toHaveBeenCalled()
    expect(siren.nudge).toHaveBeenCalled()
    expect(useSirenStore.getState().silenced).toEqual([])
    expect(button('Silence')).toBeInTheDocument()
  })

  it('sounds by itself when the browser allows it', async () => {
    vi.mocked(siren.autoplay).mockResolvedValue(true)
    render(ui())
    expect(await screen.findByRole('button', { name: 'Silence' })).toBeInTheDocument()
    expect(siren.start).toHaveBeenCalled()
  })

  it('keeps the button when the browser blocks sound', async () => {
    render(ui())
    await act(async () => {})
    expect(siren.start).not.toHaveBeenCalled()
    expect(button('Sound the alarm')).toBeInTheDocument()
  })

  it('doesn’t turn into Silence under a finger that was already down', async () => {
    let allow!: (ok: boolean) => void
    vi.mocked(siren.autoplay).mockReturnValue(new Promise((r) => (allow = r)))
    render(ui())
    act(() => void fireEvent.pointerDown(screen.getByRole('button', { name: 'Sound the alarm' })))
    await act(async () => allow(true))
    expect(button('Silence')).not.toBeInTheDocument()
  })

  it('shows Silence straight away if the alarm can already be heard', () => {
    vi.mocked(siren.ready).mockReturnValue(true)
    useSirenStore.setState({ unlocked: true })
    render(ui())
    expect(button('Silence')).toBeInTheDocument()
  })

  it('Silence stops it and goes to the SOS page to respond', () => {
    vi.mocked(siren.ready).mockReturnValue(true)
    useSirenStore.setState({ unlocked: true })
    render(ui())
    press('Silence')
    expect(siren.stop).toHaveBeenCalled()
    expect(alarm()).not.toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/sos')
  })

  it('View and respond closes it without silencing', () => {
    render(ui())
    press('View and respond')
    expect(alarm()).not.toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/sos')
    expect(useSirenStore.getState().silenced).toEqual([])
  })

  it('opens again for a new SOS after being closed', () => {
    const { rerender } = render(ui())
    press('View and respond')
    data.alerts = [sos('a1'), sos('a2')]
    rerender(ui())
    expect(alarm()).toBeInTheDocument()
  })

  it('never opens for my own SOS, or one I have acknowledged', () => {
    data.alerts = [sos('a1', 'me'), sos('a2', 'ben', ['me'])]
    render(ui())
    expect(alarm()).not.toBeInTheDocument()
  })

  it('has no sound button when SOS sound is switched off', () => {
    useSirenStore.setState({ enabled: false })
    render(ui())
    expect(alarm()).toBeInTheDocument()
    expect(button('Sound the alarm')).not.toBeInTheDocument()
    expect(button('View and respond')).toBeInTheDocument()
  })
})
