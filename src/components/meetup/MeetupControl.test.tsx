import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Meetup } from '@/services/meetup'
import type { MemberPresence } from '@/utils/presence'
import { MeetupControl } from './MeetupControl'

const targets = vi.hoisted(() => [] as unknown[])
const service = vi.hoisted(() => ({
  getMeetup: vi.fn(),
  createMeetup: vi.fn(),
  respondMeetup: vi.fn(),
  setMeetupLate: vi.fn(),
  cancelMeetup: vi.fn(),
}))
vi.mock('@/services/meetup', () => service)
vi.mock('@/components/place/PlacePicker', () => ({
  default: ({ target, onMove }: { target: unknown; onMove: (s: object) => void }) => (
    <>
      {void targets.push(target)}
      <button type="button" onClick={() => onMove({ latitude: 14.5, longitude: 121, zoom: 5 })}>
        far
      </button>
      <button type="button" onClick={() => onMove({ latitude: 14.5, longitude: 121, zoom: 16 })}>
        near
      </button>
    </>
  ),
}))

const person = (id: string, name: string, isMe = false, role = 'member') =>
  ({ member: { userId: id, displayName: name, role }, isMe, location: null, freshness: 'none' }) as unknown as MemberPresence
const people = [person('me', 'Me', true), person('ana', 'Ana'), person('ben', 'Ben'), person('pa', 'Papa')]
const now = new Date('2026-12-16T08:00:00Z')
const meetup = (extra: Partial<Meetup> = {}): Meetup => ({
  id: 'm',
  createdBy: 'ana',
  canSayLate: true,
  name: 'SM',
  latitude: 14.5,
  longitude: 121,
  meetAt: '2026-12-16T09:00:00Z',
  answers: {
    ana: { status: 'arrived', arrivedAt: '2026-12-16T07:52:00Z', lateMinutes: null },
    ben: { status: 'cant_go', arrivedAt: null, lateMinutes: null },
    pa: { status: 'going', arrivedAt: null, lateMinutes: null },
  },
  ...extra,
})

function show(presences = people, at = now) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MeetupControl circleId="c" presences={presences} now={at} onShowOnMap={() => {}} onMeetup={() => {}} />
    </QueryClientProvider>,
  )
}
const open = async () => userEvent.click(await screen.findByRole('button', { name: /SM/ }))

beforeEach(() => {
  vi.clearAllMocks()
  service.getMeetup.mockResolvedValue({ available: true, meetup: meetup() })
  service.createMeetup.mockResolvedValue(undefined)
  service.respondMeetup.mockResolvedValue(undefined)
  service.cancelMeetup.mockResolvedValue(undefined)
  service.setMeetupLate.mockResolvedValue(undefined)
})

describe('MeetupControl', () => {
  it('shows nothing while the database has no meet-ups', async () => {
    service.getMeetup.mockResolvedValue({ available: false, meetup: null })
    show()
    await vi.waitFor(() => expect(service.getMeetup).toHaveBeenCalled())
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows who arrived, who is going, who can’t and who hasn’t answered', async () => {
    show()
    await open()
    expect(screen.getByText(/^Arrived/)).toBeTruthy()
    expect(screen.getByText('Going')).toBeTruthy()
    expect(screen.getByText('Can’t go', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('No answer yet')).toBeTruthy()
  })

  it.each([
    ['I’m going', 'going'],
    ['Can’t go', 'cant_go'],
    ['I’m here', 'arrived'],
  ])('%s', async (label, status) => {
    show()
    await open()
    await userEvent.click(screen.getByRole('button', { name: label }))
    expect(service.respondMeetup).toHaveBeenCalledWith('m', status)
  })

  it('links to directions to the pin', async () => {
    show()
    await open()
    expect(screen.getByRole('link', { name: 'Directions' }).getAttribute('href')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=14.500000%2C121.000000',
    )
  })

  const imGoing = (lateMinutes: number | null, canSayLate = true) =>
    service.getMeetup.mockResolvedValue({
      available: true,
      meetup: meetup({ canSayLate, answers: { me: { status: 'going', arrivedAt: null, lateMinutes } } }),
    })

  it.each([
    ['15 min', 15],
    ['30 min', 30],
    ['1 hour', 60],
  ])('running late: %s', async (label, minutes) => {
    imGoing(null)
    show()
    await open()
    await userEvent.click(screen.getByRole('button', { name: label }))
    expect(service.setMeetupLate).toHaveBeenCalledWith('m', minutes)
  })

  it('shows how late someone is, and lets them take it back', async () => {
    imGoing(15)
    show()
    await open()
    expect(screen.getByText('Going · 15 min late')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'On time' }))
    expect(service.setMeetupLate).toHaveBeenCalledWith('m', null)
  })

  it('doesn’t offer running late until the database can keep it', async () => {
    imGoing(null, false)
    show()
    await open()
    expect(screen.queryByText('Running late?')).toBeNull()
  })

  it('doesn’t offer “I’m here” hours early', async () => {
    show(people, new Date('2026-12-16T05:00:00Z'))
    await open()
    expect(screen.queryByRole('button', { name: 'I’m here' })).toBeNull()
  })

  it('lets only the person who set it, or an admin, cancel', async () => {
    show()
    await open()
    expect(screen.queryByRole('button', { name: 'Cancel meet-up' })).toBeNull()
  })

  it('asks before cancelling', async () => {
    show([person('me', 'Me', true, 'owner'), ...people.slice(1)])
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel meet-up' }))
    expect(service.cancelMeetup).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
    expect(service.cancelMeetup).toHaveBeenCalledWith('m')
  })

  it('leaves the map alone when my location refreshes while I’m picking the spot', async () => {
    service.getMeetup.mockResolvedValue({ available: true, meetup: null })
    const at = () => [{ ...person('me', 'Me', true), location: { latitude: 14.6, longitude: 121 } } as unknown as MemberPresence]
    const client = new QueryClient()
    const ui = () => (
      <QueryClientProvider client={client}>
        <MeetupControl circleId="c" presences={at()} now={now} onShowOnMap={() => {}} onMeetup={() => {}} />
      </QueryClientProvider>
    )
    const { rerender } = render(ui())
    await userEvent.click(await screen.findByRole('button', { name: 'Meet up' }))
    await screen.findByRole('button', { name: 'near' })
    targets.length = 0
    rerender(ui())
    rerender(ui())
    expect(targets.length).toBeGreaterThan(0)
    expect(new Set(targets).size).toBe(1)
  })

  it('creates one, but not from a zoomed-out map', async () => {
    service.getMeetup.mockResolvedValue({ available: true, meetup: null })
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Meet up' }))
    await userEvent.type(screen.getByLabelText('Where are you meeting?'), 'SM')
    await userEvent.click(await screen.findByRole('button', { name: 'far' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send to circle' }))
    expect(service.createMeetup).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'near' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send to circle' }))
    expect(service.createMeetup).toHaveBeenCalledWith(
      expect.objectContaining({ circleId: 'c', name: 'SM', latitude: 14.5, longitude: 121 }),
    )
  })
})
