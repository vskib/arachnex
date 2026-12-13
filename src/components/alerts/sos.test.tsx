import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { queryClient } from '@/services/queryClient'
import * as sos from '@/services/sos'
import type { SosAlert } from '@/types/activity'
import type { CircleSummary } from '@/types/circle'
import type { CircleRole } from '@/types/database'
import { AlertCard } from './AlertCard'
import { SosBanner } from './SosBanner'
import { SosTrigger } from './SosTrigger'

vi.mock('@/services/sos')
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' }, status: 'signed_in' }) }))
vi.mock('@/services/location', () => ({ getCircleLocations: vi.fn(async () => []), startTracking: vi.fn() }))
vi.mock('@/services/circle', () => {
  const member = (userId: string, displayName: string) => ({ userId, displayName, role: 'member', sharing: 'off' })
  return {
    listMyCircles: vi.fn(async () => [{ id: 'c1', name: 'Family', description: null, myRole: 'member' }]),
    getCircleMembers: vi.fn(async () => [member('me', 'Me'), member('ben', 'Ben')]),
    getMySharing: vi.fn(async () => ({ c1: 'off' })),
  }
})

const family: CircleSummary = { id: 'c1', name: 'Family', description: null, myRole: 'member' }
const now = new Date('2026-12-13T10:05:00Z')
const alert = (over: Partial<SosAlert> = {}): SosAlert => ({
  id: 'a1',
  circleId: 'c1',
  senderId: 'ben',
  senderName: 'Ben',
  senderAvatarUrl: null,
  status: 'active',
  location: { latitude: 14.5547, longitude: 121.0244, accuracyM: 12, receivedAt: '2026-12-13T09:00:00Z' },
  createdAt: '2026-12-13T10:00:00Z',
  closedAt: null,
  acknowledgments: [],
  ...over,
})

const wrap = (ui: React.ReactNode, path = '/') =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  // jsdom has no modal support.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  queryClient.clear()
  vi.mocked(sos.createSos).mockReset()
  vi.mocked(sos.listOpenAlerts).mockReset().mockResolvedValue([])
})

describe('SosTrigger', () => {
  const trigger = <SosTrigger circles={[family]} circle={family} onSelectCircle={() => {}} myUserId="me" />

  it('sends nothing until confirmed, and says no location goes with it when not sharing', async () => {
    vi.mocked(sos.createSos).mockResolvedValue()
    wrap(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Send SOS' }))
    expect(sos.createSos).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    await waitFor(() => expect(dialog).toHaveTextContent('Ben will see this'))
    expect(dialog).toHaveTextContent('You’re not sharing your location with Family')
    expect(dialog).toHaveTextContent('does not contact emergency services')
    await userEvent.click(screen.getByRole('button', { name: 'Send SOS now' }))
    expect(sos.createSos).toHaveBeenCalledWith('c1')
  })

  it('says plainly when the SOS was not sent', async () => {
    vi.mocked(sos.createSos).mockRejectedValue(new TypeError('Failed to fetch'))
    wrap(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Send SOS' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send SOS now' }))
    expect(await screen.findByText('Your SOS was not sent.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  })

  it('fails at once while offline instead of queueing the SOS for later', async () => {
    vi.mocked(sos.createSos).mockRejectedValue(new TypeError('Failed to fetch'))
    onlineManager.setOnline(false)
    try {
      queryClient.setQueryData(['circle-members', 'c1'], [])
      wrap(<SosTrigger circles={[family]} circle={family} onSelectCircle={() => {}} myUserId="me" />)
      queryClient.setQueryData(['circle-members', 'c1'], [{ userId: 'ben', displayName: 'Ben' }])
      await waitFor(() => expect(screen.getByRole('button', { name: 'Send SOS' })).toBeEnabled())
      await userEvent.click(screen.getByRole('button', { name: 'Send SOS' }))
      await userEvent.click(screen.getByRole('button', { name: 'Send SOS now' }))
      expect(await screen.findByText('Your SOS was not sent.')).toBeInTheDocument()
    } finally {
      onlineManager.setOnline(true)
    }
  })
})

describe('AlertCard', () => {
  const buttons = (a: SosAlert, myUserId: string, myRole: CircleRole) => {
    const view = wrap(<AlertCard alert={a} circleName="Family" myUserId={myUserId} myRole={myRole} now={now} />)
    const names = screen.getAllByRole('button').map((b) => b.textContent)
    view.unmount()
    return names
  }

  it('offers each person only what the server lets them do', () => {
    expect(buttons(alert(), 'me', 'member')).toEqual(['I’ve seen this', 'Show on tracker'])
    expect(buttons(alert(), 'me', 'owner')).toEqual(['I’ve seen this', 'Show on tracker', 'Mark as resolved'])
    expect(buttons(alert(), 'ben', 'member')).toEqual(['I’m safe now', 'False alarm'])
  })

  it('shows how old the attached location is, separately from the alert', () => {
    wrap(<AlertCard alert={alert()} circleName="Family" myUserId="me" myRole="member" now={now} />)
    expect(screen.getByText('Family · 5 min ago')).toBeInTheDocument()
    expect(screen.getByText(/from 1 h ago/)).toBeInTheDocument()
  })
})

describe('SosBanner', () => {
  it('shows an alert I have not acknowledged, then goes away once I have', async () => {
    vi.mocked(sos.listOpenAlerts).mockResolvedValue([alert()])
    wrap(<SosBanner />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Ben sent an SOS to Family/)
    queryClient.setQueryData(['sos', 'open', 'me'], [alert({ acknowledgments: [{ userId: 'me', name: 'Me', at: '' }] })])
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
