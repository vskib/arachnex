import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { available, check, ask, openSettings } = vi.hoisted(() => ({
  available: vi.fn(),
  check: vi.fn(),
  ask: vi.fn(),
  openSettings: vi.fn(),
}))
vi.mock('@/services/backgroundLocation', () => ({ backgroundLocationAvailable: available, openAppSettings: openSettings }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: check, requestPermissions: ask },
}))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }))

import { useBackgroundSharing } from '@/stores/backgroundSharing'
import { BackgroundSharing } from './BackgroundSharing'

const name = 'Keep sharing when the app is closed'
const on = () => useBackgroundSharing.getState().enabled.me

beforeEach(() => {
  vi.clearAllMocks()
  available.mockReturnValue(true)
  check.mockResolvedValue({ display: 'granted' })
  useBackgroundSharing.setState({ enabled: {} })
})

describe('BackgroundSharing', () => {
  it('isn’t offered on the website', () => {
    available.mockReturnValue(false)
    render(<BackgroundSharing />)
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('starts off', () => {
    render(<BackgroundSharing />)
    expect(screen.getByRole('switch', { name })).not.toBeChecked()
  })

  it('explains what it does before turning on', async () => {
    render(<BackgroundSharing />)
    await userEvent.click(screen.getByRole('switch', { name }))
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument()
    expect(on()).toBeFalsy()
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }))
    await waitFor(() => expect(on()).toBe(true))
  })

  it('stays off if notifications are refused, since the notification is how you know it’s running', async () => {
    check.mockResolvedValue({ display: 'prompt' })
    ask.mockResolvedValue({ display: 'denied' })
    render(<BackgroundSharing />)
    await userEvent.click(screen.getByRole('switch', { name }))
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }))
    expect(await screen.findByText(/Allow notifications/)).toBeInTheDocument()
    expect(on()).toBeFalsy()
  })

  it('turns itself on when they come back having allowed notifications', async () => {
    check.mockResolvedValue({ display: 'denied' })
    ask.mockResolvedValue({ display: 'denied' })
    render(<BackgroundSharing />)
    await userEvent.click(screen.getByRole('switch', { name }))
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Open settings' }))
    expect(openSettings).toHaveBeenCalled()

    check.mockResolvedValue({ display: 'granted' })
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(on()).toBe(true))
    expect(screen.queryByText(/Allow notifications/)).not.toBeInTheDocument()
  })

  it('turns off in one tap', async () => {
    useBackgroundSharing.setState({ enabled: { me: true } })
    render(<BackgroundSharing />)
    await userEvent.click(screen.getByRole('switch', { name }))
    expect(on()).toBe(false)
  })
})
