import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { NotificationCenter } from './NotificationCenter'

const state = vi.hoisted(() => ({
  unread: 1,
  announcementUnread: true,
  markRead: vi.fn(),
  save: vi.fn(),
  pinned: null as null | { id: string; title: string; message: string; links: string[] },
}))
const latest = { id: 'a2', title: 'Version 2.3', message: 'Out now', links: [] }

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))
vi.mock('@/hooks/useCircle', () => ({ useMyCircles: () => ({ data: [] }) }))
vi.mock('@/hooks/useActivity', () => ({
  useNotifications: () => ({
    items: [{ id: 'e1', type: 'check_in', circleId: 'c1', createdAt: '2026-12-17T01:00:00Z' }],
    isUnread: () => true,
    unread: state.unread,
    isError: false,
    error: null,
    isLoading: false,
  }),
  useSaveNotificationSettings: () => ({ mutate: state.save }),
}))
vi.mock('@/components/activity/describeActivity', () => ({
  describeActivity: () => ({ icon: () => null, text: 'Ben checked in', tone: 'normal' }),
}))
vi.mock('@/hooks/useAnnouncements', () => ({ usePinnedAnnouncement: () => ({ data: state.pinned }) }))
vi.mock('@/components/app/AppUpdateProvider', () => ({
  useAppUpdate: () => ({
    nativeUpdate: null,
    developerAnnouncement: latest,
    announcementUnread: state.announcementUnread,
    markAnnouncementRead: state.markRead,
  }),
}))

const open = async () => {
  render(
    <MemoryRouter>
      <NotificationCenter />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
}

beforeEach(() => {
  state.unread = 1
  state.announcementUnread = true
  state.pinned = { id: 'p1', title: 'Community rules', message: 'Be kind', links: [] }
  state.markRead.mockReset()
  state.save.mockReset()
})

describe('NotificationCenter', () => {
  it('shows circle activity without announcements, and marks only that as seen', async () => {
    await open()
    expect(screen.getByText('Ben checked in')).toBeInTheDocument()
    expect(screen.queryByText('Version 2.3')).not.toBeInTheDocument()
    expect(screen.queryByText('Community rules')).not.toBeInTheDocument()
    expect(state.save).toHaveBeenCalledTimes(1)
    expect(state.markRead).not.toHaveBeenCalled()
  })

  it('shows the pinned announcement first in its own tab, and marks it read there', async () => {
    await open()
    await userEvent.click(screen.getByRole('tab', { name: /ARACHNEX/ }))
    expect(screen.queryByText('Ben checked in')).not.toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Pinned')
    expect(rows[0]).toHaveTextContent('Community rules')
    expect(rows[1]).toHaveTextContent('Version 2.3')
    expect(state.markRead).toHaveBeenCalledTimes(1)
  })

  it('opens on announcements when that’s the only thing new', async () => {
    state.unread = 0
    await open()
    expect(screen.getByRole('tab', { name: /ARACHNEX/ })).toHaveAttribute('aria-selected', 'true')
    expect(state.save).not.toHaveBeenCalled()
  })

  it('lists an announcement once when the newest is also the pinned one', async () => {
    state.unread = 0
    state.pinned = latest
    await open()
    expect(screen.getAllByText('Version 2.3')).toHaveLength(1)
  })
})
