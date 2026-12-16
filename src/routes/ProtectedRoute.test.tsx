import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { Session } from '@supabase/supabase-js'
import { GuestRoute, ProtectedRoute } from './ProtectedRoute'
import { safeRedirect } from '@/utils/validation'
import { readPendingInvite, savePendingInvite } from '@/services/invitation'
import { useAuthStore } from '@/stores/authStore'

function LoginProbe() {
  const loc = useLocation()
  return <p>login page, from={(loc.state as { from?: string } | null)?.from}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginProbe />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<p>tracker</p>} />
          <Route path="/invite" element={<p>invite page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const fakeSession = { user: { id: 'u1' } } as unknown as Session

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'signed_out', session: null })
    localStorage.clear()
  })

  it('shows a loading state while the session is being restored', () => {
    useAuthStore.setState({ status: 'loading' })
    renderAt('/')
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('sends signed-out users to login and keeps the invitation hash', () => {
    renderAt('/invite#abc123')
    expect(screen.getByText('login page, from=/invite#abc123')).toBeInTheDocument()
  })

  it('shows the landing page at "/" to signed-out visitors', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('One thread between you and home.')
    expect(screen.queryByText('tracker')).not.toBeInTheDocument()
  })

  it('lets signed-in users through', () => {
    useAuthStore.setState({ status: 'signed_in', session: fakeSession })
    renderAt('/')
    expect(screen.getByText('tracker')).toBeInTheDocument()
  })

  it('moves signed-in users off the login page', () => {
    useAuthStore.setState({ status: 'signed_in', session: fakeSession })
    renderAt('/login')
    expect(screen.getByText('tracker')).toBeInTheDocument()
  })
})

describe('pending invitations across sign-in', () => {
  const TOKEN = 'k'.repeat(43)
  beforeEach(() => localStorage.clear())

  it('saves the invite when a signed-out user opens an invitation link', () => {
    useAuthStore.setState({ status: 'signed_out', session: null })
    renderAt(`/invite#${TOKEN}`)
    expect(readPendingInvite()).toBe(TOKEN)
  })

  it('sends a user who signs in elsewhere (e.g. after email confirmation) back to the invite', () => {
    savePendingInvite(TOKEN)
    useAuthStore.setState({ status: 'signed_in', session: fakeSession })
    renderAt('/login')
    expect(screen.getByText('invite page')).toBeInTheDocument()
  })
})

describe('safeRedirect', () => {
  it('only allows in-app paths', () => {
    expect(safeRedirect('/invite#t')).toBe('/invite#t')
    expect(safeRedirect('https://evil.example')).toBe('/')
    expect(safeRedirect('//evil.example')).toBe('/')
    expect(safeRedirect(undefined)).toBe('/')
  })
})
