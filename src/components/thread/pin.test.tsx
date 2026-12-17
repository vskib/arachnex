import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { queryClient } from '@/services/queryClient'
import * as threads from '@/services/thread'
import * as rides from '@/services/ride'
import * as pins from '@/services/threadPin'
import { ThreadPinSettings } from '@/components/profile/ThreadPinSettings'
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
const mine = (dueIn: number): SafetyThread => ({
  id: 't1',
  circleId: 'c1',
  ownerId: 'me',
  ownerName: 'Me',
  ownerAvatarUrl: null,
  note: null,
  place: null,
  tiedAt: inMinutes(-60),
  dueAt: inMinutes(dueIn),
  checkingBy: null,
})
const given = (...list: SafetyThread[]) => vi.mocked(threads.listThreads).mockResolvedValue(list)
const show = (ui: React.ReactNode = <ThreadPanel circleId="c1" circleName="Family" myUserId="me" />) =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
const needsPin = { code: 'AX423', message: 'Your safety thread is late. Let go of it with your PIN first' }

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  given()
  vi.mocked(rides.listRides).mockResolvedValue({})
  vi.mocked(rides.photoUrls).mockResolvedValue({})
  vi.mocked(pins.hasThreadPin).mockResolvedValue(true)
  vi.mocked(pins.setThreadPin).mockResolvedValue()
})

describe('a late thread', () => {
  beforeEach(() => given(mine(-5)))

  it('asks for the PIN before letting go', async () => {
    vi.mocked(threads.releaseThread).mockRejectedValueOnce(needsPin)
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    await userEvent.type(await screen.findByLabelText('Your PIN'), '4821')
    await userEvent.click(screen.getByRole('button', { name: 'Let go' }))
    await waitFor(() => expect(threads.releaseThread).toHaveBeenLastCalledWith('t1', '4821'))
  })

  it('asks for the PIN before adding time', async () => {
    vi.mocked(threads.extendThread).mockRejectedValueOnce(needsPin)
    show()
    await userEvent.click(await screen.findByRole('button', { name: '15 more min' }))
    await userEvent.type(await screen.findByLabelText('Your PIN'), '4821')
    await userEvent.click(screen.getByRole('button', { name: 'Add 15 min' }))
    await waitFor(() => expect(threads.extendThread).toHaveBeenLastCalledWith({ threadId: 't1', minutes: 15, pin: '4821' }))
  })

  it('says how many tries are left after a wrong PIN, and clears the box', async () => {
    vi.mocked(threads.releaseThread)
      .mockRejectedValueOnce(needsPin)
      .mockRejectedValueOnce({ code: 'AX422', message: 'Wrong PIN. 3 tries left' })
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    await userEvent.type(await screen.findByLabelText('Your PIN'), '0000')
    await userEvent.click(screen.getByRole('button', { name: 'Let go' }))
    expect(await screen.findByText('Wrong PIN. 3 tries left.')).toBeInTheDocument()
    expect(screen.getByLabelText('Your PIN')).toHaveValue('')
  })

  it('tells someone who forgot it what to do', async () => {
    vi.mocked(threads.releaseThread).mockRejectedValueOnce(needsPin)
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    expect(await screen.findByText(/whoever checks on you can confirm you’re safe/)).toBeInTheDocument()
  })

  it('shows no PIN box to someone who never set one', async () => {
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    await waitFor(() => expect(threads.releaseThread).toHaveBeenCalledWith('t1'))
    expect(screen.queryByLabelText('Your PIN')).not.toBeInTheDocument()
  })
})

describe('my ride', () => {
  beforeEach(() => {
    given(mine(30))
    vi.mocked(rides.listRides).mockResolvedValue({ t1: { plate: 'ABC 1234', photos: [] } })
  })

  it('can’t be removed or have its plate changed when I have a PIN', async () => {
    show()
    await screen.findByText('ABC 1234')
    await userEvent.click(await screen.findByRole('button', { name: 'Add or change' }))
    expect(await screen.findByText(/can’t be changed now/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Plate number')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  })

  it('stays editable without a PIN', async () => {
    vi.mocked(pins.hasThreadPin).mockResolvedValue(false)
    show()
    expect(await screen.findByRole('button', { name: 'Remove' })).toBeInTheDocument()
  })
})

describe('the tie form', () => {
  it('suggests a PIN to someone without one', async () => {
    vi.mocked(pins.hasThreadPin).mockResolvedValue(false)
    show()
    expect((await screen.findByRole('link', { name: 'Set a PIN' })).getAttribute('href')).toBe('/profile/pin')
  })

  it('says nothing to someone who has one', async () => {
    show()
    await screen.findByRole('button', { name: 'Tie a thread' })
    expect(screen.queryByRole('link', { name: 'Set a PIN' })).not.toBeInTheDocument()
  })
})

describe('ThreadPinSettings', () => {
  const fill = async (label: string, value: string) => userEvent.type(await screen.findByLabelText(label), value)

  it('sets a first PIN, typed twice', async () => {
    vi.mocked(pins.hasThreadPin).mockResolvedValue(false)
    show(<ThreadPinSettings />)
    await fill('New PIN', '4821')
    await fill('New PIN again', '4821')
    expect(screen.queryByLabelText('Current PIN')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Set PIN' }))
    await waitFor(() => expect(pins.setThreadPin).toHaveBeenCalledWith({ next: '4821' }))
  })

  it('won’t send two PINs that don’t match', async () => {
    vi.mocked(pins.hasThreadPin).mockResolvedValue(false)
    show(<ThreadPinSettings />)
    await fill('New PIN', '4821')
    await fill('New PIN again', '4812')
    await userEvent.click(screen.getByRole('button', { name: 'Set PIN' }))
    expect(await screen.findByText(/don’t match/)).toBeInTheDocument()
    expect(pins.setThreadPin).not.toHaveBeenCalled()
  })

  it('needs the current PIN to change it', async () => {
    show(<ThreadPinSettings />)
    await fill('Current PIN', '4821')
    await fill('New PIN', '9375')
    await fill('New PIN again', '9375')
    await userEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
    await waitFor(() => expect(pins.setThreadPin).toHaveBeenCalledWith({ next: '9375', current: '4821' }))
  })

  it('takes the account password instead, for a forgotten PIN', async () => {
    show(<ThreadPinSettings />)
    await userEvent.click(await screen.findByRole('button', { name: 'I forgot my PIN' }))
    await fill('Account password', 'hunter22')
    await fill('New PIN', '9375')
    await fill('New PIN again', '9375')
    await userEvent.click(screen.getByRole('button', { name: 'Change PIN' }))
    await waitFor(() => expect(pins.setThreadPin).toHaveBeenCalledWith({ next: '9375', password: 'hunter22' }))
  })

  it('removes it with the current PIN', async () => {
    show(<ThreadPinSettings />)
    await fill('Current PIN', '4821')
    await userEvent.click(screen.getByRole('button', { name: 'Remove PIN' }))
    await waitFor(() => expect(pins.setThreadPin).toHaveBeenCalledWith({ next: null, current: '4821' }))
  })
})
