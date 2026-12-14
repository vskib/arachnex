import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FirstTimeTutorial } from './FirstTimeTutorial'

describe('FirstTimeTutorial', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows the walkthrough and skips without losing app access', async () => {
    const user = userEvent.setup()
    render(<FirstTimeTutorial />)

    expect(screen.getByRole('heading', { name: 'Welcome to ArachneX' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Skip tutorial' }))

    expect(screen.queryByRole('heading', { name: 'Welcome to ArachneX' })).not.toBeInTheDocument()
    expect(localStorage.getItem('arx-first-time-tutorial-complete')).toBe('true')
  })

  it('advances through the tutorial and persists completion', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<FirstTimeTutorial />)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'Build your circle' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { name: 'Know when help is needed' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Get started' }))
    expect(localStorage.getItem('arx-first-time-tutorial-complete')).toBe('true')

    rerender(<FirstTimeTutorial />)
    expect(screen.queryByRole('heading', { name: 'Know when help is needed' })).not.toBeInTheDocument()
  })
})
