import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import AcceptInvitation from './AcceptInvitation'
import * as invitation from '@/services/invitation'

vi.mock('@/services/invitation', async (orig) => {
  const actual = await orig<typeof import('@/services/invitation')>()
  return { ...actual, previewInvitation: vi.fn(), acceptInvitation: vi.fn() }
})
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, status: 'signed_in' }) }))

const TOKEN = 'T'.repeat(43)
const preview = {
  circleId: 'c1',
  circleName: 'Family',
  inviterDisplayName: 'Olga',
  inviterUsername: 'olga',
  memberCount: 3,
  expiresAt: '2026-12-18T00:00:00Z',
  alreadyMember: false,
}

function CircleProbe() {
  const loc = useLocation()
  return <p>circle page, joined={(loc.state as { joined?: string } | null)?.joined ?? 'none'}</p>
}

function renderPage(hash = '') {
  window.history.replaceState(null, '', `/invite${hash}`)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/invite']}>
        <Routes>
          <Route path="/invite" element={<AcceptInvitation />} />
          <Route path="/circle" element={<CircleProbe />} />
          <Route path="/" element={<p>home</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AcceptInvitation', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(invitation.previewInvitation).mockReset()
    vi.mocked(invitation.acceptInvitation).mockReset()
  })

  it('asks for a code when there is no link, and joins with it', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    vi.mocked(invitation.acceptInvitation).mockResolvedValue({ circleId: 'c1', alreadyMember: false })
    renderPage()
    expect(screen.getByRole('heading', { name: 'Join a circle' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Invitation code'), 'k7qm')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/Codes have 8/)).toBeInTheDocument()
    expect(invitation.previewInvitation).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Invitation code'), '-4xnp')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Join circle' }))
    expect(await screen.findByText('circle page, joined=Family')).toBeInTheDocument()
    expect(invitation.acceptInvitation).toHaveBeenCalledWith('K7QM4XNP')
  })

  it('lets a mistyped code be corrected', async () => {
    vi.mocked(invitation.previewInvitation).mockRejectedValueOnce({ code: 'AX404', message: 'Invitation not found' })
    renderPage('#K7QM4XNP')
    expect(await screen.findByText(/No invitation matches K7QM-4XNP/)).toBeInTheDocument()
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    await userEvent.type(screen.getByLabelText('Invitation code'), 'K7QM4XNQ')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'Join Family' })).toBeInTheDocument()
  })

  it('shows who invited you, says joining does not share location, and strips the token from the URL', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    renderPage(`#${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'Join Family' })).toBeInTheDocument()
    expect(screen.getByText(/invited you/)).toHaveTextContent('Olga (@olga) invited you. 3 people are in this circle.')
    expect(screen.getByText(/Joining doesn’t share your location/)).toBeInTheDocument()
    expect(window.location.hash).toBe('')
    expect(invitation.previewInvitation).toHaveBeenCalledWith(TOKEN)
  })

  it('joins only after an explicit click, then clears the pending invite', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    vi.mocked(invitation.acceptInvitation).mockResolvedValue({ circleId: 'c1', alreadyMember: false })
    renderPage(`#${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Family' })
    expect(invitation.acceptInvitation).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Join circle' }))
    expect(await screen.findByText('circle page, joined=Family')).toBeInTheDocument()
    expect(invitation.acceptInvitation).toHaveBeenCalledWith(TOKEN)
    expect(invitation.readPendingInvite()).toBeNull()
  })

  it('declining clears the pending invite without joining', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    renderPage(`#${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Family' })
    await userEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(await screen.findByText('home')).toBeInTheDocument()
    expect(invitation.acceptInvitation).not.toHaveBeenCalled()
    expect(invitation.readPendingInvite()).toBeNull()
  })

  it('resumes from a pending invite saved before sign-up', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue(preview)
    invitation.savePendingInvite(TOKEN)
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Join Family' })).toBeInTheDocument()
  })

  it('explains a used-up link and forgets it', async () => {
    vi.mocked(invitation.previewInvitation).mockRejectedValue({ code: 'AX412', message: 'Invitation already used' })
    renderPage(`#${TOKEN}`)
    expect(await screen.findByText(/already been used/i)).toBeInTheDocument()
    expect(invitation.readPendingInvite()).toBeNull()
  })

  it('tells existing members they are already in', async () => {
    vi.mocked(invitation.previewInvitation).mockResolvedValue({ ...preview, alreadyMember: true })
    renderPage(`#${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'You’re already in Family' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Join circle' })).not.toBeInTheDocument()
  })
})
