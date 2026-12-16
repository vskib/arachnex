import { expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Register from './Register'

it('explains the username rules before they are broken', () => {
  render(
    <MemoryRouter>
      <Register />
    </MemoryRouter>,
  )
  expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(
    '3–24 lowercase letters, numbers or underscores.',
  )
})
