import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Bone, SkeletonForm, SkeletonMap, SkeletonPage, SkeletonRows } from './Skeleton'

describe('Skeleton', () => {
  it.each([SkeletonForm, SkeletonMap, SkeletonPage, SkeletonRows])('%o tells screen readers what is loading', (Shape) => {
    render(<Shape label="Loading places" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading places')
  })

  it.each(['rounded-full', 'rounded-none'])('lets the caller choose %s', (radius) => {
    const { container } = render(<Bone className={radius} />)
    expect(container.firstElementChild).toHaveClass(radius)
    expect(container.firstElementChild).not.toHaveClass('rounded-ctl')
  })
})
