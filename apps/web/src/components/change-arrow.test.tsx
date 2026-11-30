import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChangeArrow } from '@/components/change-arrow.tsx'

// The mock build's threshold is 2 points (KB §6, ratings.change_arrow_min).
function renderArrow(change: number | null, exact?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ChangeArrow change={change} exact={exact} />
    </QueryClientProvider>,
  )
}

describe('ChangeArrow', () => {
  it('fixture 10: no arrow for +1, up for +2, down for −3', async () => {
    renderArrow(1, 1.4)
    expect(await screen.findByLabelText('No meaningful change in 28 days (+1.4)')).toHaveAttribute(
      'title',
      '28-day change: +1.4',
    )
    renderArrow(2, 1.6)
    expect(await screen.findByRole('img', { name: 'Up 2 in 28 days' })).toHaveTextContent(
      '28-day change: +1.6',
    )
    renderArrow(-3)
    expect(await screen.findByRole('img', { name: 'Down 3 in 28 days' })).toBeInTheDocument()
  })

  it('shows nothing without a rating 28 days ago', () => {
    const { container } = renderArrow(null)
    expect(container.querySelector('[title]')).toBeNull()
  })
})
