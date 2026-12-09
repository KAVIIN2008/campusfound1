import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ListingSkeleton from './ListingSkeleton.jsx'

describe('ListingSkeleton', () => {
  it('announces loading and renders six accessible placeholder cards', () => {
    render(<ListingSkeleton label="Loading lost items" />)

    const status = screen.getByRole('status', { name: 'Loading lost items' })
    expect(status.getAttribute('aria-busy')).toBe('true')
    expect(document.querySelectorAll('.listing-skeleton-card').length).toBe(6)
  })
})
