import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/services/queryClient'
import * as service from '@/services/announcements'
import { DeveloperSection } from './DeveloperSection'

vi.mock('@/services/announcements', async (original) => ({
  ...(await original<typeof import('@/services/announcements')>()),
  amIDeveloper: vi.fn(),
  listAnnouncements: vi.fn(),
  sendAnnouncement: vi.fn(),
  deleteAnnouncement: vi.fn(),
  setAnnouncementPin: vi.fn(),
  listFeedback: vi.fn(),
}))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'dev' }, status: 'signed_in' }) }))

const sent = { id: 'a1', title: 'New APK', message: 'Out now', url: null, created_at: '2026-12-16T01:00:00Z' }

const show = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <DeveloperSection />
    </QueryClientProvider>,
  )

beforeEach(() => {
  queryClient.clear()
  vi.mocked(service.amIDeveloper).mockReset().mockResolvedValue(true)
  vi.mocked(service.listAnnouncements).mockReset().mockResolvedValue([sent])
  vi.mocked(service.sendAnnouncement).mockReset().mockResolvedValue('a2')
  vi.mocked(service.deleteAnnouncement).mockReset().mockResolvedValue()
  vi.mocked(service.setAnnouncementPin).mockReset().mockResolvedValue()
  vi.mocked(service.listFeedback).mockReset().mockResolvedValue([
    { username: 'mira', rating: 4, feedback: 'Add dark tiles', updated_at: '2026-12-16T02:00:00Z' },
  ])
})

describe('DeveloperSection', () => {
  it('is hidden for normal users', async () => {
    vi.mocked(service.amIDeveloper).mockResolvedValue(false)
    show()
    await waitFor(() => expect(service.amIDeveloper).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Developer' })).not.toBeInTheDocument()
  })

  it('sends after confirming', async () => {
    show()
    await userEvent.type(await screen.findByLabelText('Title'), 'Version 1.5')
    await userEvent.type(screen.getByLabelText('Message'), 'Download the new APK.')
    await userEvent.click(screen.getByRole('button', { name: 'Add link' }))
    await userEvent.type(screen.getByLabelText('Link'), 'https://github.com/vskib/arachnex/releases/latest')
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('This notifies every ARACHNEX user.')
    expect(service.sendAnnouncement).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    expect(service.sendAnnouncement).toHaveBeenCalledWith({
      title: 'Version 1.5',
      message: 'Download the new APK.',
      links: ['https://github.com/vskib/arachnex/releases/latest'],
    })
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveValue(''))
    await waitFor(() => expect(service.listAnnouncements).toHaveBeenCalledTimes(2))
  })

  it('shows the link box only after tapping +, and drops the link when it’s removed', async () => {
    show()
    await userEvent.type(await screen.findByLabelText('Title'), 'Hi')
    await userEvent.type(screen.getByLabelText('Message'), 'No link this time.')
    expect(screen.queryByLabelText('Link')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add link' }))
    await userEvent.type(screen.getByLabelText('Link'), 'http://not-safe')
    await userEvent.click(screen.getByRole('button', { name: 'Remove link' }))
    expect(screen.queryByLabelText('Link')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send' }))
    expect(service.sendAnnouncement).toHaveBeenCalledWith({ title: 'Hi', message: 'No link this time.', links: [] })
  })

  it('sends more than one link', async () => {
    show()
    await userEvent.type(await screen.findByLabelText('Title'), 'Hi')
    await userEvent.type(screen.getByLabelText('Message'), 'Two links.')
    await userEvent.click(screen.getByRole('button', { name: 'Add link' }))
    await userEvent.type(screen.getByLabelText('Link'), 'https://a.ph')
    await userEvent.click(screen.getByRole('button', { name: 'Add another link' }))
    await userEvent.type(screen.getByLabelText('Link 2'), 'https://b.ph')
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send' }))
    expect(service.sendAnnouncement).toHaveBeenCalledWith({
      title: 'Hi', message: 'Two links.', links: ['https://a.ph', 'https://b.ph'],
    })
  })

  it('limits lengths', async () => {
    show()
    expect(await screen.findByLabelText('Title')).toHaveAttribute('maxLength', '80')
    expect(screen.getByLabelText('Message')).toHaveAttribute('maxLength', '5000')
  })

  it('shows the server’s error when a send fails', async () => {
    vi.mocked(service.sendAnnouncement).mockRejectedValue({ code: 'AX422', message: 'The link must start with https://' })
    show()
    await userEvent.type(await screen.findByLabelText('Title'), 'Hi')
    await userEvent.type(screen.getByLabelText('Message'), 'There')
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send' }))
    expect(await screen.findByText(/The link must start with https/)).toBeInTheDocument()
  })

  it('deletes a sent announcement', async () => {
    show()
    const item = (await screen.findByText('New APK')).closest('li')!
    await userEvent.click(within(item).getByRole('button', { name: 'Delete' }))
    expect(service.deleteAnnouncement).toHaveBeenCalledWith('a1')
  })

  it('pins a sent announcement', async () => {
    show()
    const item = (await screen.findByText('New APK')).closest('li')!
    await userEvent.click(within(item).getByRole('button', { name: 'Pin' }))
    expect(service.setAnnouncementPin).toHaveBeenCalledWith('a1', true)
  })

  it('unpins the pinned one', async () => {
    vi.mocked(service.listAnnouncements).mockResolvedValue([{ ...sent, pinned_at: '2026-12-17T01:00:00Z' }])
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Unpin' }))
    expect(service.setAnnouncementPin).toHaveBeenCalledWith('a1', false)
  })

  it('lists feedback with username, stars and text', async () => {
    show()
    const item = (await screen.findByText('Add dark tiles')).closest('li')!
    expect(item).toHaveTextContent('mira')
    expect(item).toHaveTextContent('4/5')
  })
})
