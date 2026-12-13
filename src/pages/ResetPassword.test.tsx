import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { changePassword, openRecoveryLink, parseRecoveryLink } from '@/services/passwordReset'
import ResetPassword from './ResetPassword'

vi.mock('@/services/passwordReset', async (original) => ({
  ...(await original<typeof import('@/services/passwordReset')>()),
  openRecoveryLink: vi.fn(),
  changePassword: vi.fn(),
}))

function open(hash: string) {
  window.history.replaceState(null, '', `/reset-password${hash}`)
  render(
    <MemoryRouter>
      <ResetPassword />
    </MemoryRouter>,
  )
}

async function save(password: string, confirm = password) {
  for (const [label, value] of [
    ['New password', password] as const,
    ['Confirm new password', confirm] as const,
  ]) {
    await userEvent.clear(screen.getByLabelText(label))
    await userEvent.type(screen.getByLabelText(label), value)
  }
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
}

describe('parseRecoveryLink', () => {
  it('reads our own link, Supabase’s default one, and a failed one', () => {
    expect(parseRecoveryLink('#token_hash=abc')).toEqual({ kind: 'token', tokenHash: 'abc' })
    expect(parseRecoveryLink('#access_token=a&refresh_token=r&type=recovery')).toEqual({
      kind: 'session',
      accessToken: 'a',
      refreshToken: 'r',
    })
    expect(parseRecoveryLink('#error=access_denied&error_code=otp_expired')).toEqual({ kind: 'expired' })
  })

  it('ignores sessions that aren’t for a reset', () => {
    expect(parseRecoveryLink('#access_token=a&refresh_token=r&type=signup')).toBeNull()
    expect(parseRecoveryLink('')).toBeNull()
  })
})

describe('ResetPassword', () => {
  beforeEach(() => {
    vi.mocked(openRecoveryLink).mockReset().mockResolvedValue(undefined)
    vi.mocked(changePassword).mockReset().mockResolvedValue(undefined)
  })

  it('uses the link only once a valid password is sent, and hides the token', async () => {
    open('#token_hash=abc')
    expect(window.location.hash).toBe('')
    await save('long enough 1', 'something else')
    expect(screen.getByText('Passwords don’t match.')).toBeInTheDocument()
    expect(openRecoveryLink).not.toHaveBeenCalled()

    await save('long enough 1')
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument()
    expect(openRecoveryLink).toHaveBeenCalledWith({ kind: 'token', tokenHash: 'abc' })
    expect(changePassword).toHaveBeenCalledWith('long enough 1')
  })

  it('never changes a password when the link is refused', async () => {
    vi.mocked(openRecoveryLink).mockRejectedValue({ status: 403, message: 'Email link is invalid or has expired' })
    open('#token_hash=abc')
    await save('long enough 1')
    expect(await screen.findByRole('link', { name: 'Send a new link' })).toBeInTheDocument()
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('lets a refused password be retried without using the link again', async () => {
    vi.mocked(changePassword).mockRejectedValueOnce(new Error('New password should be different from the old password.'))
    open('#token_hash=abc')
    await save('long enough 1')
    expect(await screen.findByText(/should be different/)).toBeInTheDocument()
    await save('long enough 2')
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument()
    expect(openRecoveryLink).toHaveBeenCalledTimes(1)
  })

  it('offers a new link when there is none', () => {
    open('')
    expect(screen.getByRole('heading', { name: 'This link doesn’t work' })).toBeInTheDocument()
  })
})
