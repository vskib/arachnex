import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { queryClient } from '@/services/queryClient'
import * as threads from '@/services/thread'
import * as rides from '@/services/ride'
import { useRideUploads } from '@/stores/rideUploads'
import type { SafetyThread } from '@/types/activity'
import { ThreadPanel } from './ThreadPanel'

vi.mock('@/services/thread')
vi.mock('@/services/ride')
vi.mock('@/services/threadPin')
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' }, status: 'signed_in' }) }))
vi.mock('@/services/circle', () => ({
  listMyCircles: async () => [{ id: 'c1', name: 'Family', description: null, myRole: 'member' }],
  getMySharing: async () => ({ c1: 'on' }),
}))
vi.mock('@/services/place', () => ({ listPlaces: async () => [] }))

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()
const thread = (over: Partial<SafetyThread> = {}): SafetyThread => ({
  id: 't1',
  circleId: 'c1',
  ownerId: 'ben',
  ownerName: 'Ben',
  ownerAvatarUrl: null,
  note: null,
  place: null,
  tiedAt: inMinutes(-10),
  dueAt: inMinutes(30),
  checkingBy: null,
  ...over,
})
const given = (...list: SafetyThread[]) => vi.mocked(threads.listThreads).mockResolvedValue(list)
const givenRide = (plate: string | null, photos: string[] = []) => {
  vi.mocked(rides.listRides).mockResolvedValue({ t1: { plate, photos } })
  vi.mocked(rides.photoUrls).mockResolvedValue(Object.fromEntries(photos.map((p) => [p, `https://signed.test/${p}`])))
}
const show = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ThreadPanel circleId="c1" circleName="Family" myUserId="me" />
      </MemoryRouter>
    </QueryClientProvider>,
  )
const photo = new File(['x'], 'plate.jpg', { type: 'image/jpeg' })
const pick = (file = photo) => fireEvent.change(screen.getByLabelText('Take a photo'), { target: { files: [file] } })

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  useRideUploads.setState({ jobs: {} })
  URL.createObjectURL = () => 'blob:preview'
  URL.revokeObjectURL = () => {}
  given()
  vi.mocked(threads.tieThread).mockResolvedValue('t1')
  vi.mocked(rides.clearRide).mockResolvedValue()
  vi.mocked(rides.listRides).mockResolvedValue({})
  vi.mocked(rides.photoUrls).mockResolvedValue({})
})

describe('tying a thread with a ride', () => {
  it('keeps the ride fields closed until asked for', async () => {
    show()
    const add = await screen.findByRole('button', { name: 'Add your ride' })
    expect(screen.queryByLabelText('Plate number')).not.toBeInTheDocument()
    await userEvent.click(add)
    expect(screen.getByLabelText('Plate number')).toBeInTheDocument()
    expect(screen.getByText(/Family can see this right away/)).toBeInTheDocument()
  })

  it('sends nothing about a ride when none was added', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Tie a thread' }))
    await waitFor(() => expect(threads.tieThread).toHaveBeenCalled())
    expect(rides.saveRide).not.toHaveBeenCalled()
  })

  it('sends the plate and photos for the new thread', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add your ride' }))
    await userEvent.type(screen.getByLabelText('Plate number'), 'ABC 1234')
    pick()
    await userEvent.click(screen.getByRole('button', { name: 'Tie a thread' }))
    await waitFor(() => expect(rides.saveRide).toHaveBeenCalledWith('t1', { plate: 'ABC 1234', files: [photo] }, expect.any(Function)))
  })

  it('forgets what was typed if the section is closed again', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add your ride' }))
    await userEvent.type(screen.getByLabelText('Plate number'), 'ABC 1234')
    await userEvent.click(screen.getByRole('button', { name: 'Remove ride details' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tie a thread' }))
    await waitFor(() => expect(threads.tieThread).toHaveBeenCalled())
    expect(rides.saveRide).not.toHaveBeenCalled()
  })

  it('keeps the thread tied when the ride can’t be sent, and offers to retry', async () => {
    vi.mocked(threads.tieThread).mockImplementation(async () => {
      given(thread({ ownerId: 'me' }))
      return 't1'
    })
    vi.mocked(rides.saveRide).mockRejectedValueOnce(new Error('offline'))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add your ride' }))
    pick()
    await userEvent.click(screen.getByRole('button', { name: 'Tie a thread' }))
    expect(await screen.findByRole('button', { name: 'I’m safe, let go' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(rides.saveRide).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument())
  })
})

describe('retrying', () => {
  it('does not upload again the photos that already got through', async () => {
    const second = new File(['y'], 'side.jpg', { type: 'image/jpeg' })
    vi.mocked(rides.saveRide).mockImplementationOnce(async (_id, _ride, sent) => {
      sent(photo)
      throw new Error('offline')
    })
    await useRideUploads.getState().send('t1', { files: [photo, second] })
    await useRideUploads.getState().retry('t1')
    expect(vi.mocked(rides.saveRide).mock.calls[1]![1].files).toEqual([second])
  })
})

describe('seeing a ride', () => {
  it('shows the circle the plate while the person is still on the way', async () => {
    given(thread())
    givenRide('ABC 1234')
    show()
    expect(await screen.findByText('ABC 1234')).toBeInTheDocument()
    expect(screen.getByText('Ben is on the way')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
  })

  it('shows it on a snapped thread too', async () => {
    given(thread({ dueAt: inMinutes(-5) }))
    givenRide('ABC 1234')
    show()
    expect(await screen.findByText('ABC 1234')).toBeInTheDocument()
  })

  it('shows the photos', async () => {
    given(thread())
    givenRide(null, ['ben/t1/a.jpg'])
    show()
    expect((await screen.findByAltText('Ride photo 1')).getAttribute('src')).toBe('https://signed.test/ben/t1/a.jpg')
  })

  it('still shows the thread when ride details can’t load', async () => {
    given(thread())
    vi.mocked(rides.listRides).mockRejectedValue(new Error('relation does not exist'))
    show()
    expect(await screen.findByText('Ben is on the way')).toBeInTheDocument()
  })
})

describe('my own running thread', () => {
  it('lets me add a ride after tying', async () => {
    given(thread({ ownerId: 'me' }))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add your ride' }))
    await userEvent.type(screen.getByLabelText('Plate number'), 'XYZ 987')
    await userEvent.click(screen.getByRole('button', { name: 'Send to Family' }))
    await waitFor(() => expect(rides.saveRide).toHaveBeenCalledWith('t1', { plate: 'XYZ 987', files: [] }, expect.any(Function)))
  })

  it('lets me remove it before the thread snaps', async () => {
    given(thread({ ownerId: 'me' }))
    givenRide('ABC 1234')
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(rides.clearRide).toHaveBeenCalledWith('me', 't1'))
  })

  it('shows the plate as fixed, not as a box to type in, once the thread has snapped', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(-5) }))
    givenRide('ABC 1234')
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add or change' }))
    expect(screen.queryByLabelText('Plate number')).not.toBeInTheDocument()
    expect(screen.getByText(/can’t be changed while your thread is late/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send to Family' })).toBeDisabled()
    pick()
    await userEvent.click(screen.getByRole('button', { name: 'Send to Family' }))
    await waitFor(() => expect(rides.saveRide).toHaveBeenCalledWith('t1', { plate: undefined, files: [photo] }, expect.any(Function)))
  })

  it('clears the plate when it is emptied', async () => {
    given(thread({ ownerId: 'me' }))
    givenRide('ABC 1234')
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add or change' }))
    await userEvent.clear(screen.getByLabelText('Plate number'))
    await userEvent.click(screen.getByRole('button', { name: 'Send to Family' }))
    await waitFor(() => expect(rides.saveRide).toHaveBeenCalledWith('t1', { plate: '', files: [] }, expect.any(Function)))
  })

  it('doesn’t offer to remove it once the thread has snapped', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(-5) }))
    givenRide('ABC 1234')
    show()
    expect(await screen.findByText('ABC 1234')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  })
})
