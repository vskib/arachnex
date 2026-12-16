import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import Register from './Register'

const bar = () => screen.getByRole('progressbar', { name: 'Account details completed' })
const done = () => Number(bar().getAttribute('aria-valuenow'))
const type = (label: string, value: string) => userEvent.type(screen.getByLabelText(label), value)

describe('Register checklist', () => {
  it('fills in as each requirement is met, and goes back when one is undone', async () => {
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    )
    expect(done()).toBe(0)

    await type('Display name', 'Maria')
    expect(done()).toBe(1)
    await type('Username', 'maria_c')
    expect(done()).toBe(2)
    await type('Email', 'maria@example.com')
    expect(done()).toBe(3)
    await type('Password', 'long enough 1')
    expect(done()).toBe(4)
    await type('Confirm password', 'long enough 1')
    expect(done()).toBe(5)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(done()).toBe(6)

    await type('Password', 'x')
    expect(done()).toBe(5)
    expect(screen.getByText('Passwords match').closest('li')).toHaveAttribute('data-done', 'false')
  })
})
