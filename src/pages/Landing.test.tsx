import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Landing from './Landing'

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('@/services/appRating', () => ({
  fetchPublicAppRatings: async () =>
    [5, 5, 5, 1, 1].map((rating, i) => ({
      masked_username: `u${i}`,
      rating,
      updated_at: `2026-12-1${5 - i}T00:00:00Z`,
    })),
}))

const show = () =>
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  )

describe('Landing', () => {
  it('leads with the headline and a way to sign up', () => {
    show()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('One thread between you and home.')
    expect(screen.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/register')
  })

  it('explains the three features in one section', () => {
    show()
    for (const name of ['You choose who sees you', 'Tie a thread before you go', 'SOS in one press']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('says to call 911, and that an SOS can arrive as a notification', () => {
    show()
    expect(screen.getByText(/Call 911 first/)).toBeInTheDocument()
    expect(screen.getByText(/as a notification if they turned those on/)).toBeInTheDocument()
    expect(screen.queryByText(/won’t see it until they open it/)).not.toBeInTheDocument()
  })

  it('shows the latest three ratings, with the average of all that were loaded', async () => {
    show()
    expect(await screen.findByText('3.4')).toBeInTheDocument()
    expect(screen.getAllByRole('article').filter((a) => a.closest('.rating-list'))).toHaveLength(3)
  })

  it('keeps the law to one line that links to the user agreement', () => {
    show()
    expect(screen.getByRole('link', { name: 'Read the laws that apply' })).toHaveAttribute('href', '/terms#consent')
    expect(screen.queryByText(/Cyberstalking/)).not.toBeInTheDocument()
  })
})
