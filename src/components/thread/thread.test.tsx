import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { queryClient } from '@/services/queryClient'
import * as service from '@/services/thread'
import * as rideService from '@/services/ride'
import type { SafetyThread } from '@/types/activity'
import { timeFieldIn } from '@/utils/thread'
import { ThreadBanner } from './ThreadBanner'
import { ThreadLine } from './ThreadLine'
import { ThreadPanel } from './ThreadPanel'

vi.mock('@/services/thread')
vi.mock('@/services/ride')
vi.mock('@/services/threadPin')
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' }, status: 'signed_in' }) }))
const app = vi.hoisted(() => ({ sharing: 'on', places: [] as object[] }))
vi.mock('@/services/circle', () => ({
  listMyCircles: async () => [{ id: 'c1', name: 'Family', description: null, myRole: 'member' }],
  getMySharing: async () => ({ c1: app.sharing }),
}))
vi.mock('@/services/place', () => ({ listPlaces: async () => app.places }))

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()
const thread = (over: Partial<SafetyThread> = {}): SafetyThread => ({
  id: 't1',
  circleId: 'c1',
  ownerId: 'ben',
  ownerName: 'Ben',
  ownerAvatarUrl: null,
  note: 'Walking home',
  place: null,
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
  vi.mocked(rideService.listRides).mockResolvedValue({})
  vi.mocked(rideService.photoUrls).mockResolvedValue({})
  given()
  app.sharing = 'on'
  app.places = []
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

  it('keeps the form behind a row when collapsible', async () => {
    show(<ThreadPanel circleId="c1" circleName="Family" myUserId="me" collapsible />)
    const row = await screen.findByRole('button', { name: /Tie a safety thread/ })
    expect(screen.queryByLabelText('There by')).not.toBeInTheDocument()
    await userEvent.click(row)
    expect(screen.getByLabelText('There by')).toBeInTheDocument()
  })

  it('never hides a running thread behind the row', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(20) }))
    show(<ThreadPanel circleId="c1" circleName="Family" myUserId="me" collapsible />)
    expect(await screen.findByRole('button', { name: 'I’m safe, let go' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tie a safety thread/ })).not.toBeInTheDocument()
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

  it('plays the drop when my thread lets go, then shows the form', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(30) }))
    vi.mocked(service.releaseThread).mockImplementation(async () => {
      given()
    })
    show(panel)
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Thread let go. You’re safe.')
    expect(document.querySelector('svg[data-released="true"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Tie a thread' })).not.toBeInTheDocument()
    fireEvent.animationEnd(document.querySelector('[data-spider-drop]')!)
    expect(await screen.findByRole('button', { name: 'Tie a thread' })).toBeInTheDocument()
    expect(document.querySelector('svg[data-released="true"]')).toBeNull()
  })

  it('does not play the drop when letting go fails', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(30) }))
    vi.mocked(service.releaseThread).mockRejectedValue(new Error('You’re offline'))
    show(panel)
    await userEvent.click(await screen.findByRole('button', { name: 'I’m safe, let go' }))
    expect(await screen.findByText(/You’re offline/)).toBeInTheDocument()
    expect(document.querySelector('svg[data-released="true"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'I’m safe, let go' })).toBeInTheDocument()
  })

  it('does not play the drop when switching to another circle', async () => {
    given(thread({ ownerId: 'me', dueAt: inMinutes(30) }))
    const { rerender } = show(panel)
    await screen.findByRole('button', { name: 'I’m safe, let go' })
    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThreadPanel circleId="c2" circleName="Work" myUserId="me" />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Heading out?' })).toBeInTheDocument()
    expect(document.querySelector('svg[data-released="true"]')).toBeNull()
  })

  it('does not play the drop on first load without a thread', async () => {
    show(panel)
    await screen.findByRole('button', { name: 'Tie a thread' })
    expect(document.querySelector('svg[data-released="true"]')).toBeNull()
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

describe('a thread headed for a saved place', () => {
  const home = { id: 'p1', circleId: 'c1', createdBy: 'ben', name: 'Home', latitude: 14.5, longitude: 121, radiusM: 150 }
  const choose = async (name: string) => userEvent.selectOptions(await screen.findByRole('combobox', { name: /Where to/ }), name)
  const tie = () => userEvent.click(screen.getByRole('button', { name: 'Tie a thread' }))
  const sent = () => vi.mocked(service.tieThread).mock.calls[0]![0]

  it('lets go by itself unless told otherwise', async () => {
    app.places = [home]
    show(panel)
    await choose('Home')
    expect(screen.getByRole('switch', { name: /Let go by itself/ })).toBeChecked()
    await tie()
    expect(sent()).toMatchObject({ circleId: 'c1', placeId: 'p1' })
    expect(sent().note).toBeUndefined()
  })

  it('can be let go by hand instead', async () => {
    app.places = [home]
    show(panel)
    await choose('Home')
    await userEvent.click(screen.getByRole('switch', { name: /Let go by itself/ }))
    await tie()
    expect(sent()).toMatchObject({ note: 'Home' })
    expect(sent().placeId).toBeUndefined()
  })

  it('needs sharing, and says so', async () => {
    app.places = [home]
    app.sharing = 'paused'
    show(panel)
    await choose('Home')
    expect(screen.getByRole('switch', { name: /Let go by itself/ })).toBeDisabled()
    expect(screen.getByText('Share your location with Family first.')).toBeInTheDocument()
    await tie()
    expect(sent().placeId).toBeUndefined()
  })

  it('still takes somewhere that isn’t saved', async () => {
    app.places = [home]
    show(panel)
    await screen.findByRole('combobox', { name: /Where to/ })
    await userEvent.type(screen.getByRole('textbox', { name: 'Somewhere else' }), 'Gym')
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    await tie()
    expect(sent()).toMatchObject({ note: 'Gym' })
  })

  it('tells its owner whether it will let go by itself', async () => {
    given(thread({ ownerId: 'me', note: null, place: 'Home', dueAt: inMinutes(20) }))
    const { unmount } = show(panel)
    expect(await screen.findByText(/It lets go by itself when you get to Home/)).toBeInTheDocument()
    unmount()
    queryClient.clear()
    app.sharing = 'paused'
    show(panel)
    expect(await screen.findByText(/You’re not sharing your location with Family, so let go yourself/)).toBeInTheDocument()
  })

  it('shows others where it is headed', async () => {
    given(thread({ note: null, place: 'Home', dueAt: inMinutes(20) }))
    show(panel)
    expect(await screen.findByText('Headed for Home')).toBeInTheDocument()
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

describe('ThreadLine when let go', () => {
  it('finishes on the end of the drop, only once', () => {
    vi.useFakeTimers()
    const done = vi.fn()
    render(<ThreadLine progress={0.5} snapped={false} released onDone={done} />)
    fireEvent.animationEnd(document.querySelector('[data-spider-drop]')!)
    vi.advanceTimersByTime(2000)
    expect(done).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('finishes after 1.5 s even if nothing animates', () => {
    vi.useFakeTimers()
    const done = vi.fn()
    render(<ThreadLine progress={0.5} snapped={false} released onDone={done} />)
    vi.advanceTimersByTime(1499)
    expect(done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(done).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
