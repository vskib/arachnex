import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { siren } from '@/services/siren'
import { useSirenStore } from '@/stores/sirenStore'
import { useSosSiren } from '@/hooks/useSosSiren'
import { useAccessibilityStore } from '@/stores/accessibilityStore'
import { SosBanner } from './SosBanner'
import { SosFlash } from './SosFlash'

vi.mock('@/services/siren', () => ({
  siren: { unlock: vi.fn(() => true), start: vi.fn(), stop: vi.fn() },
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
      <SosFlash />
      <SosBanner />
    </>
  )
}
const ui = (path = '/') => (
  <MemoryRouter initialEntries={[path]}>
    <Harness />
  </MemoryRouter>
)
const tap = () => act(() => void fireEvent.pointerDown(document.body))

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useSirenStore.setState({ enabled: true, unlocked: false, silenced: [] })
  useAccessibilityStore.getState().update({ screenFlash: true })
  data.alerts = [sos('a1')]
})

describe('SOS siren', () => {
  it('waits for the first tap, then rings for an SOS that is already open', () => {
    render(ui())
    expect(siren.start).not.toHaveBeenCalled()
    tap()
    expect(siren.start).toHaveBeenCalled()
  })

  it('never rings for the person who sent it', () => {
    data.alerts = [sos('a1', 'me')]
    render(ui())
    tap()
    expect(siren.start).not.toHaveBeenCalled()
  })

  it('stops once I acknowledge it', () => {
    const { rerender } = render(ui())
    tap()
    vi.mocked(siren.stop).mockClear()
    data.alerts = [sos('a1', 'ben', ['me'])]
    rerender(ui())
    expect(siren.stop).toHaveBeenCalled()
  })

  it('stops once the sender closes it', () => {
    const { rerender } = render(ui())
    tap()
    vi.mocked(siren.stop).mockClear()
    data.alerts = []
    rerender(ui())
    expect(siren.stop).toHaveBeenCalled()
  })

  it('stops on Silence, and rings again for a new SOS', () => {
    const { rerender } = render(ui())
    tap()
    vi.mocked(siren.start).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Silence' }))
    expect(siren.stop).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Silence' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Ben sent an SOS')
    data.alerts = [sos('a1'), sos('a2')]
    rerender(ui())
    expect(siren.start).toHaveBeenCalledTimes(1)
  })

  it('offers Silence on the SOS page too', () => {
    render(ui('/sos'))
    tap()
    expect(screen.getByRole('button', { name: 'Silence' })).toBeInTheDocument()
  })

  it('does not ring when the sound is switched off', () => {
    useSirenStore.setState({ enabled: false })
    render(ui())
    tap()
    expect(siren.start).not.toHaveBeenCalled()
  })

  const flash = () => screen.queryByTestId('sos-flash')

  it('flashes red for someone else’s SOS, even before any tap', () => {
    render(ui())
    expect(flash()).toBeInTheDocument()
  })

  it('still flashes with the sound switched off, and Silence stops it', () => {
    useSirenStore.setState({ enabled: false })
    render(ui())
    expect(flash()).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Silence' }))
    expect(flash()).not.toBeInTheDocument()
  })

  it('doesn’t flash when screen flash is switched off', () => {
    useAccessibilityStore.getState().update({ screenFlash: false })
    render(ui())
    expect(flash()).not.toBeInTheDocument()
  })

  it('doesn’t flash for my own SOS, or one I have acknowledged', () => {
    data.alerts = [sos('a1', 'me'), sos('a2', 'ben', ['me'])]
    render(ui())
    expect(flash()).not.toBeInTheDocument()
  })

  it('stops when the signed-in app goes away', () => {
    const { unmount } = render(ui())
    tap()
    vi.mocked(siren.stop).mockClear()
    unmount()
    expect(siren.stop).toHaveBeenCalled()
  })
})
