import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TextField } from './TextField'

describe('TextField', () => {
  it('shows and hides a password, keeping it and not submitting the form', async () => {
    const onSubmit = vi.fn()
    render(
      <form onSubmit={onSubmit}>
        <TextField label="Password" type="password" />
      </form>,
    )
    const field = screen.getByLabelText('Password')
    await userEvent.type(field, 'secret words')
    expect(field).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field).toHaveAttribute('type', 'text')
    expect(field).toHaveValue('secret words')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field).toHaveAttribute('type', 'password')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('has no such button on other fields', () => {
    render(<TextField label="Email" type="email" />)
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
