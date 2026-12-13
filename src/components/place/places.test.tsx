import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { CircleMember } from '@/types/circle'
import type { PlaceAlert } from '@/types/place'
import { PlacesSection } from './PlacesSection'
import { PlaceToast } from './PlaceToast'

const service = vi.hoisted(() => ({
  listPlaces: vi.fn(),
  listPlaceAlerts: vi.fn(),
  addPlace: vi.fn(),
  removePlace: vi.fn(),
  setPlaceAlerts: vi.fn(),
}))
const settings = vi.hoisted(() => ({ places: true }))
const notify = vi.hoisted(() => vi.fn())
vi.mock('@/services/place', () => service)
vi.mock('@/services/location', () => ({ getCircleLocations: async () => [] }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))
vi.mock('@/hooks/useActivity', () => ({ useNotificationSettings: () => ({ data: settings }) }))
vi.mock('@/services/circle', () => ({ listMyCircles: async () => [{ id: 'c', name: 'Family' }] }))
vi.mock('@/services/notification', () => ({ showDeviceNotification: notify }))
vi.mock('./PlacePicker', () => ({
  default: ({ onMove }: { onMove: (s: object) => void }) => (
    <>
      <button type="button" onClick={() => onMove({ latitude: 14.5, longitude: 121, zoom: 5 })}>
        far
      </button>
      <button type="button" onClick={() => onMove({ latitude: 14.5, longitude: 121, zoom: 16 })}>
        near
      </button>
    </>
  ),
}))

const member = (userId: string, extra: Partial<CircleMember> = {}): CircleMember => ({
  userId,
  role: 'member',
  joinedAt: '',
  displayName: userId,
  username: userId,
  avatarUrl: null,
  avatarFrame: null,
  sharing: 'on',
  sharingChangedAt: null,
  announcesPlaces: false,
  ...extra,
})
const alert = (userId: string, kind: 'arrived' | 'left', at: string): PlaceAlert => ({
  key: `c:${userId}:${at}`,
  circleId: 'c',
  userId,
  userName: userId,
  placeId: 'p1',
  placeName: 'Home',
  kind,
  at,
})

let client: QueryClient
const show = (ui: React.ReactElement) => render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
const section = (members: CircleMember[]) =>
  show(<PlacesSection circleId="c" circleName="Family" members={members} myUserId="me" myRole="member" />)

beforeEach(() => {
  vi.resetAllMocks()
  settings.places = true
  notify.mockResolvedValue(undefined)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const place = { circleId: 'c', latitude: 1, longitude: 1, radiusM: 150 }
  service.listPlaces.mockResolvedValue([
    { ...place, id: 'p1', name: 'Home', createdBy: 'me' },
    { ...place, id: 'p2', name: 'School', createdBy: 'ana' },
  ])
  service.listPlaceAlerts.mockResolvedValue([])
  service.addPlace.mockResolvedValue(undefined)
  service.setPlaceAlerts.mockResolvedValue(undefined)
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
})

describe('PlacesSection', () => {
  it('announces me only once I share and ask for it', async () => {
    const { unmount } = section([member('me', { sharing: 'off' })])
    expect(screen.getByRole('switch')).toBeDisabled()
    unmount()
    section([member('me'), member('ana', { announcesPlaces: true }), member('ben')])
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText(/Also announced: ana\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch'))
    expect(service.setPlaceAlerts).toHaveBeenCalledWith('c', true)
  })

  it('lets a plain member remove only their own places', async () => {
    section([member('me')])
    expect(await screen.findByRole('button', { name: 'Remove Home' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove School' })).not.toBeInTheDocument()
  })

  it('saves a place only when the pin is precise', async () => {
    section([member('me')])
    await userEvent.click(screen.getByRole('button', { name: 'Add a place' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Lola ' } })
    await userEvent.click(await screen.findByText('far'))
    const save = screen.getByText('Save place')
    await userEvent.click(save)
    expect(screen.getByText(/Zoom in/)).toBeInTheDocument()
    expect(service.addPlace).not.toHaveBeenCalled()
    await userEvent.click(screen.getByText('near'))
    await userEvent.click(save)
    await vi.waitFor(() => expect(service.addPlace).toHaveBeenCalled())
    expect(service.addPlace.mock.calls[0]![0]).toEqual({ circleId: 'c', name: 'Lola', latitude: 14.5, longitude: 121, radiusM: 150 })
  })
})

describe('PlaceToast', () => {
  // React Query tells its observers a tick later.
  const update = (alerts: PlaceAlert[]) =>
    act(async () => {
      client.setQueryData(['place-alerts', 'me'], alerts)
      await new Promise((r) => setTimeout(r, 10))
    })

  it('says who just arrived, but not what happened before the app opened, nor my own', async () => {
    service.listPlaceAlerts.mockResolvedValue([alert('Ana', 'arrived', '2026-12-13T08:00:00Z')])
    show(<PlaceToast />)
    await vi.waitFor(() => expect(client.getQueryData(['place-alerts', 'me'])).toHaveLength(1))
    await act(() => new Promise((r) => setTimeout(r, 10)))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await update([alert('me', 'arrived', '2026-12-13T09:00:00Z')])
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await update([alert('Ana', 'left', '2026-12-13T10:00:00Z')])
    expect(screen.getByRole('status')).toHaveTextContent('Ana left Home')
    expect(notify).not.toHaveBeenCalled()
  })

  it('uses a device notification in the background', async () => {
    show(<PlaceToast />)
    await vi.waitFor(() => expect(client.getQueryData(['place-alerts', 'me'])).toBeDefined())
    await update([])
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    await update([alert('Ana', 'arrived', '2026-12-13T10:00:00Z')])
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Ana arrived at Home', tag: 'place-c-Ana', key: '1797156000000' }),
    )
  })

  it('stays quiet when switched off', async () => {
    settings.places = false
    show(<PlaceToast />)
    await vi.waitFor(() => expect(client.getQueryData(['place-alerts', 'me'])).toBeDefined())
    await update([])
    await update([alert('Ana', 'arrived', '2026-12-13T10:00:00Z')])
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})
