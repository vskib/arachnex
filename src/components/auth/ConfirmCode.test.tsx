import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { confirmEmail, resendCode } from '@/services/auth'
import { ConfirmCode } from './ConfirmCode'

vi.mock('@/services/auth', async (original) => ({
  ...(await original<typeof import('@/services/auth')>()),
  confirmEmail: vi.fn(),
  resendCode: vi.fn(),
}))

const field = () => screen.getByLabelText('Code')
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const press = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole('button', { name })))

describe('ConfirmCode', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(confirmEmail).mockReset().mockResolvedValue(undefined)
    vi.mocked(resendCode).mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => vi.useRealTimers())

  it('sends the digits of a pasted code', async () => {
    render(<ConfirmCode email="ana@example.test" justSent onBack={() => {}} />)
    type(' 123 456 ')
    await press('Confirm email')
    expect(confirmEmail).toHaveBeenCalledWith('ana@example.test', '123456')
  })

  it('asks for the whole code without contacting the server', async () => {
    render(<ConfirmCode email="ana@example.test" justSent onBack={() => {}} />)
    type('123')
    await press('Confirm email')
    expect(confirmEmail).not.toHaveBeenCalled()
    expect(screen.getByText('Enter the whole code from the email.')).toBeInTheDocument()
  })

  it('says what to do about a wrong or expired code', async () => {
    vi.mocked(confirmEmail).mockRejectedValue(new Error('Token has expired or is invalid'))
    render(<ConfirmCode email="ana@example.test" justSent onBack={() => {}} />)
    type('000000')
    await press('Confirm email')
    expect(screen.getByRole('alert')).toHaveTextContent('That code is wrong or has expired')
  })

  it('waits a minute between codes', async () => {
    render(<ConfirmCode email="ana@example.test" justSent onBack={() => {}} />)
    expect(screen.getByRole('button', { name: /new code in 60 s/ })).toBeDisabled()
    for (let i = 0; i < 60; i++) await act(() => vi.advanceTimersByTimeAsync(1000))
    await press('Send a new code')
    expect(resendCode).toHaveBeenCalledWith('ana@example.test')
    expect(screen.getByRole('button', { name: /new code in/ })).toBeDisabled()
  })
})
