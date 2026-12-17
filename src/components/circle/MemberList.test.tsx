import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemberList } from './MemberList'
import { LeaveCircle } from './LeaveCircle'
import { removeMember, setMemberRole, transferOwnership } from '@/services/circle'
import type { CircleMember } from '@/types/circle'
import type { CircleRole } from '@/types/database'

vi.mock('@/services/circle', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/circle')>()),
  removeMember: vi.fn(),
  setMemberRole: vi.fn(),
  transferOwnership: vi.fn(),
}))

const member = (userId: string, displayName: string, role: CircleRole): CircleMember => ({
  userId,
  displayName,
  role,
  username: displayName.toLowerCase(),
  avatarUrl: null,
  avatarFrame: null,
  joinedAt: '2026-12-01T00:00:00Z',
  sharing: 'off',
  sharingChangedAt: null,
  announcesPlaces: false,
})

const members = [member('o', 'Olga', 'owner'), member('a', 'Adam', 'admin'), member('m', 'Mia', 'member')]

function renderAs(myUserId: string, myRole: CircleRole) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemberList circleId="c1" circleName="Family" members={members} myUserId={myUserId} myRole={myRole} />
    </QueryClientProvider>,
  )
}

const buttons = (name: RegExp) => screen.queryAllByRole('button', { name }).map((b) => b.getAttribute('aria-label'))
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.mocked(removeMember).mockReset().mockResolvedValue()
  vi.mocked(setMemberRole).mockReset().mockResolvedValue()
  vi.mocked(transferOwnership).mockReset().mockResolvedValue()
})

describe('MemberList actions by role', () => {
  it('owner gets a menu for everyone but themselves', () => {
    renderAs('o', 'owner')
    expect(buttons(/^Manage /)).toEqual(['Manage Adam', 'Manage Mia'])
  })
  it('admin can remove plain members only, and has no menu', () => {
    renderAs('a', 'admin')
    expect(buttons(/^Remove /)).toEqual(['Remove Mia from Family'])
    expect(buttons(/^Manage /)).toEqual([])
  })
  it('plain members see no actions', () => {
    renderAs('m', 'member')
    expect(buttons(/^(Remove|Manage) /)).toEqual([])
  })
})

describe('owner menu', () => {
  it('offers Make admin, Make owner and Remove for a member', async () => {
    renderAs('o', 'owner')
    await click('Manage Mia')
    expect(screen.getByRole('button', { name: 'Make admin' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Make owner' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Remove admin' })).toBeNull()
  })

  it('offers Remove admin instead of Make admin for an admin', async () => {
    renderAs('o', 'owner')
    await click('Manage Adam')
    expect(screen.getByRole('button', { name: 'Remove admin' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make admin' })).toBeNull()
  })

  it('promotes only after confirming', async () => {
    renderAs('o', 'owner')
    await click('Manage Mia')
    await click('Make admin')
    expect(setMemberRole).not.toHaveBeenCalled()
    await click('Make Mia an admin')
    expect(setMemberRole).toHaveBeenCalledWith('c1', 'm', 'admin')
  })

  it('demotes only after confirming, and says invite links will stop', async () => {
    renderAs('o', 'owner')
    await click('Manage Adam')
    await click('Remove admin')
    expect(screen.getByText(/invite links they made will be cancelled/i)).toBeTruthy()
    expect(setMemberRole).not.toHaveBeenCalled()
    await click('Make Adam a member')
    expect(setMemberRole).toHaveBeenCalledWith('c1', 'a', 'member')
  })

  it('transfers only after confirming', async () => {
    renderAs('o', 'owner')
    await click('Manage Mia')
    await click('Make owner')
    expect(screen.getByText(/you’ll become an admin/i)).toBeTruthy()
    expect(transferOwnership).not.toHaveBeenCalled()
    await click('Make Mia the owner')
    expect(transferOwnership).toHaveBeenCalledWith('c1', 'm')
  })

  it('keeps the dialog open and shows why when the transfer fails', async () => {
    vi.mocked(transferOwnership).mockRejectedValue({
      code: 'AX429',
      message: 'They already own the maximum number of circles',
    })
    renderAs('o', 'owner')
    await click('Manage Mia')
    await click('Make owner')
    await click('Make Mia the owner')
    await waitFor(() => expect(screen.getByText('They already own the maximum number of circles.')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Make Mia the owner' })).toBeTruthy()
  })

  it('removes through the existing confirmation', async () => {
    renderAs('o', 'owner')
    await click('Manage Mia')
    await click('Remove')
    expect(removeMember).not.toHaveBeenCalled()
    await click('Remove from circle')
    expect(removeMember).toHaveBeenCalledWith('c1', 'm')
  })
})

describe('LeaveCircle', () => {
  it('points an owner with company at transferring', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LeaveCircle circleId="c1" circleName="Family" myRole="owner" memberCount={3} />
      </QueryClientProvider>,
    )
    expect(screen.getByText(/Make someone else the owner first/)).toBeTruthy()
  })
})
