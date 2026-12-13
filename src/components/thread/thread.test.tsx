import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { queryClient } from '@/services/queryClient'
import * as service from '@/services/thread'
import type { SafetyThread } from '@/types/activity'
import { timeFieldIn } from '@/utils/thread'
import { ThreadBanner } from './ThreadBanner'
import { ThreadPanel } from './ThreadPanel'

vi.mock('@/services/thread')
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' }, status: 'signed_in' }) }))
vi.mock('@/services/circle', () => ({
  listMyCircles: vi.fn(async () => [{ id: 'c1', name: 'Family', description: null, myRole: 'member' }]),
}))

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()
const thread = (over: Partial<SafetyThread> = {}): SafetyThread => ({
  id: 't1',
  circleId: 'c1',
  ownerId: 'ben',
  ownerName: 'Ben',
  ownerAvatarUrl: null,
  note: 'Walking home',
  tiedAt: inMinutes(-60),
  dueAt: inMinutes(-5),
  checkingBy: null,
  ...over,
})

const show = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
const panel = <ThreadPanel circleId="c1" circleName="Family" myUserId="me" />
const given = (...threads: SafetyThread[]) => vi.mocked(service.listThreads).mockResolvedValue(threads)

beforeEach(() => {
  queryClient.clear()
  vi.resetAllMocks()
  given()
})

describe('ThreadPanel', () => {
  it('ties a thread with the time and place', async () => {
    show(panel)
    await userEvent.type(await screen.findByLabelText(/Where to/), 'Gym')
    await userEvent.click(screen.getByRole('button', { name: '30 min' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tie a thread' }))
    const sent = vi.mocked(service.tieThread).mock.calls[0]![0]
    expect(sent).toMatchObject({ circleId: 'c1', note: 'Gym' })
    expect(sent.minutes).toBeGreaterThanOrEqual(30)
    expect(sent.minutes).toBeLessThanOrEqual(35)
  })

  it('does not accept a time under five minutes away', async () => {
    show(panel)
    const d = new Date(Date.now() + 2 * 60_000)
    const soon = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    fireEvent.change(await screen.findByLabelText('There by'), { target: { value: soon } })
    expect(screen.getByRole('button', { name: 'Tie a thread' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('There by'), { target: { value: timeFieldIn(60, new Date()) } })
    expect(screen.getByRole('button', { name: 'Tie a thread' })).toBeEnabled()
  })

  it('lets go of my own, and asks for more time', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(20) }))
    show(panel)
    await userEvent.click(await screen.findByRole('button', { name: '15 more min' }))
    expect(service.extendThread).toHaveBeenCalledWith({ threadId: 't1', minutes: 15 })
    await userEvent.click(screen.getByRole('button', { name: 'I’m safe, let go' }))
    await waitFor(() => expect(service.releaseThread).toHaveBeenCalledWith('t1'))
    expect(screen.queryByRole('button', { name: 'Tie a thread' })).not.toBeInTheDocument()
  })

  it('offers no actions on someone else’s thread while they have time', async () => {
    given(thread({ dueAt: inMinutes(20) }))
    show(panel)
    expect(await screen.findByText('Ben is on the way')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /check/ })).not.toBeInTheDocument()
  })

  it('only lets the person checking close a snapped one', async () => {
    given(thread())
    const { unmount } = show(panel)
    await userEvent.click(await screen.findByRole('button', { name: 'I’ll check on them' }))
    expect(service.checkOnThread).toHaveBeenCalledWith('t1')
    expect(screen.queryByRole('button', { name: 'Ben is safe' })).not.toBeInTheDocument()
    unmount()
    queryClient.clear()
    given(thread({ checkingBy: { userId: 'me', name: 'Me' } }))
    show(panel)
    await userEvent.click(await screen.findByRole('button', { name: 'Ben is safe' }))
    expect(service.releaseThread).toHaveBeenCalledWith('t1')
  })
})

describe('ThreadBanner', () => {
  it('says whose snapped and that nobody is checking', async () => {
    given(thread())
    show(<ThreadBanner />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Ben’s thread to Family snapped.*No one is checking yet/)
  })

  it('stays quiet for whoever is checking, and while there is time', async () => {
    given(
      thread({ checkingBy: { userId: 'me', name: 'Me' } }),
      thread({ id: 't2', ownerId: 'cat', dueAt: inMinutes(9) }),
      thread({ id: 't3', ownerId: 'me', dueAt: inMinutes(30) }),
    )
    show(<ThreadBanner />)
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reminds me shortly before my own is due', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(8) }))
    show(<ThreadBanner />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Are you there yet\?/)
  })
})
