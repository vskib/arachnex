import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useAccessibilityStore } from '@/stores/accessibilityStore'
import Profile from './Profile'

const dev = vi.hoisted(() => ({ is: false as boolean | undefined }))
vi.mock('@/hooks/useAnnouncements', () => ({ useIsDeveloper: () => ({ data: dev.is }) }))
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'me', email: 'ana@example.com' } }),
  useProfile: () => ({
    data: { id: 'me', display_name: 'Ana Reyes', username: 'ana', avatar_url: null, created_at: '2026-01-01' },
    isLoading: false,
    error: null,
  }),
}))
vi.mock('@/hooks/useCircle', () => ({
  useMyCircles: () => ({ data: [] }),
  useMySharing: () => ({ data: {} }),
}))
vi.mock('@/components/ui/Avatar', () => ({ Avatar: () => null }))
vi.mock('@/components/profile/DeveloperSection', () => ({ DeveloperSection: () => <p>developer tools</p> }))
vi.mock('@/components/profile/ProfileEditor', () => ({ ProfileEditor: () => null }))
vi.mock('@/components/profile/BorderSection', () => ({ BorderSection: () => null }))
vi.mock('@/components/profile/NotificationPreferences', () => ({ NotificationPreferences: () => null }))
vi.mock('@/components/auth/AccountList', () => ({ AccountList: () => null }))
vi.mock('@/components/profile/SosSoundSetting', () => ({ SosSoundSetting: () => null }))

const ui = (path = '/profile') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/profile/:section?" element={<Profile />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  dev.is = false
  localStorage.clear()
  useAccessibilityStore.getState().update({ textSize: 'default', highContrast: false, reduceMotion: false, screenFlash: true })
})

describe('Settings', () => {
  it.each([
    ['Location sharing', '/profile/sharing'],
    ['SOS alerts', '/profile/sos'],
    ['Notifications', '/profile/notifications'],
    ['Accessibility', '/profile/accessibility'],
    ['Rate ARACHNEX', '/profile/rate'],
    ['Privacy', '/profile/privacy'],
    ['Accounts on this device', '/profile/accounts'],
  ])('links %s to %s', (name, href) => {
    ui()
    expect(screen.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute('href', href)
  })

  it('shows the Developer row only to the developer', () => {
    ui()
    expect(screen.queryByRole('link', { name: /Developer/ })).not.toBeInTheDocument()
  })

  it('takes the developer to their tools', () => {
    dev.is = true
    ui()
    fireEvent.click(screen.getByRole('link', { name: /Developer/ }))
    expect(screen.getByText('developer tools')).toBeInTheDocument()
  })

  it('sends anyone else who opens the developer page back to Settings', () => {
    ui('/profile/developer')
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByText('developer tools')).not.toBeInTheDocument()
  })

  it.each([
    ['#border', 'Edit profile'],
    ['#accounts', 'Accounts on this device'],
    ['#notifications', 'Notifications'],
  ])('keeps old %s links working', (hash) => {
    ui(`/profile${hash}`)
    expect(screen.queryByRole('heading', { level: 1, name: 'Settings' })).not.toBeInTheDocument()
  })

  it('changes and remembers the accessibility options', () => {
    ui('/profile/accessibility')
    fireEvent.click(screen.getByRole('radio', { name: 'Extra large' }))
    fireEvent.click(screen.getByRole('switch', { name: 'High contrast' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    const root = document.documentElement.dataset
    expect([root.textSize, root.contrast, root.motion]).toEqual(['xl', 'high', 'reduce'])
    expect(JSON.parse(localStorage.getItem('arx-accessibility')!)).toMatchObject({ textSize: 'xl', highContrast: true, reduceMotion: true })
  })
})
