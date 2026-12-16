import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as service from '@/services/appRating'
import { AppRatingEditor } from './AppRatingEditor'

vi.mock('@/services/appRating')

const own = (rating: number, feedback: string | null = null) =>
  vi.mocked(service.fetchOwnAppRating).mockResolvedValue({
    user_id: 'u1',
    rating,
    feedback,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  })

const box = () => screen.findByLabelText('Feedback or suggestions (optional)')

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(service.fetchOwnAppRating).mockResolvedValue(null)
  vi.mocked(service.saveOwnAppRating).mockResolvedValue()
})

describe('AppRatingEditor feedback', () => {
  it('sends feedback with the chosen rating', async () => {
    own(4)
    render(<AppRatingEditor userId="u1" />)
    await userEvent.type(await box(), 'More themes')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(service.saveOwnAppRating).toHaveBeenCalledWith('u1', 4, 'More themes')
    expect(await screen.findByText('Your feedback is sent.')).toBeInTheDocument()
  })

  it('needs stars before feedback', async () => {
    render(<AppRatingEditor userId="u1" />)
    await userEvent.type(await box(), 'More themes')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByText('Pick a star rating first.')).toBeInTheDocument()
  })

  it('shows a counter up to 500', async () => {
    own(4)
    render(<AppRatingEditor userId="u1" />)
    const field = await box()
    expect(field).toHaveAttribute('maxLength', '500')
    expect(screen.getByText('0/500')).toBeInTheDocument()
    await userEvent.type(field, 'More themes')
    expect(screen.getByText('11/500')).toBeInTheDocument()
  })

  it('loads existing feedback', async () => {
    own(3, 'Old')
    render(<AppRatingEditor userId="u1" />)
    expect(await box()).toHaveValue('Old')
  })

  it('keeps saved feedback when the stars change', async () => {
    own(3, 'Old')
    render(<AppRatingEditor userId="u1" />)
    await box()
    await userEvent.click(screen.getByRole('button', { name: '5 stars' }))
    expect(service.saveOwnAppRating).toHaveBeenCalledWith('u1', 5)
  })

  it('never sends feedback with a star tap, even if loading failed', async () => {
    vi.mocked(service.fetchOwnAppRating).mockRejectedValue(new Error('offline'))
    render(<AppRatingEditor userId="u1" />)
    await screen.findByText(/offline/)
    await userEvent.click(screen.getByRole('button', { name: '4 stars' }))
    expect(service.saveOwnAppRating).toHaveBeenCalledWith('u1', 4)
  })

  it('clears feedback when the box is emptied and sent', async () => {
    own(3, 'Old')
    render(<AppRatingEditor userId="u1" />)
    await userEvent.clear(await box())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(service.saveOwnAppRating).toHaveBeenCalledWith('u1', 3, '')
  })

  it('says only the developer sees feedback', async () => {
    render(<AppRatingEditor userId="u1" />)
    expect(
      await screen.findByText(
        'Your stars appear on the landing page with your username partly hidden. Feedback is only seen by the ARACHNEX developer.',
      ),
    ).toBeInTheDocument()
  })
})
