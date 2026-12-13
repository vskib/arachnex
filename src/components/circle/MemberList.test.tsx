import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemberList } from './MemberList'
import type { CircleMember } from '@/types/circle'
import type { CircleRole } from '@/types/database'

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
  return screen.queryAllByRole('button', { name: /^Remove / }).map((b) => b.getAttribute('aria-label'))
}

describe('MemberList remove actions', () => {
  it('owner can remove the admin and the member, not herself', () => {
    expect(renderAs('o', 'owner')).toEqual(['Remove Adam from Family', 'Remove Mia from Family'])
  })
  it('admin can remove plain members only', () => {
    expect(renderAs('a', 'admin')).toEqual(['Remove Mia from Family'])
  })
  it('plain members see no remove actions', () => {
    expect(renderAs('m', 'member')).toEqual([])
  })
})
