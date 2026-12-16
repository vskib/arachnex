import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import Register from './Register'

const steps = () =>
  within(screen.getByRole('list', { name: 'Sign-up progress' }))
    .getAllByRole('listitem')
    .map((li) => li.dataset.state)
const type = (label: string, value: string) => userEvent.type(screen.getByLabelText(label), value)

describe('Register stepper', () => {
  it('moves along as each part is completed, and back when one is undone', async () => {
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    )
    expect(steps()).toEqual(['current', 'todo', 'todo', 'todo'])
    expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(
      '3–24 lowercase letters, numbers or underscores.',
    )

    await type('Display name', 'Maria')
    expect(steps()).toEqual(['current', 'todo', 'todo', 'todo'])
    await type('Username', 'maria_c')
    expect(steps()).toEqual(['done', 'current', 'todo', 'todo'])
    await type('Email', 'maria@example.com')
    expect(steps()).toEqual(['done', 'done', 'current', 'todo'])
    await type('Password', 'long enough 1')
    expect(steps()).toEqual(['done', 'done', 'current', 'todo'])
    await type('Confirm password', 'long enough 1')
    expect(steps()).toEqual(['done', 'done', 'done', 'current'])
    await userEvent.click(screen.getByRole('checkbox'))
    expect(steps()).toEqual(['done', 'done', 'done', 'done'])

    await userEvent.clear(screen.getByLabelText('Email'))
    expect(steps()).toEqual(['done', 'current', 'done', 'done'])
  })
})
