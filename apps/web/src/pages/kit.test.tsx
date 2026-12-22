import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockKit, resetMockKit } from '@/data/kit-mock.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { setRole } from '@/data/role-store.ts'
import { renderAt } from '@/test/render-app.tsx'

const first = MOCK_RIDERS[0]?.name ?? ''

describe('Kit for the coach', () => {
  afterEach(() => {
    resetMockKit()
    setRole('coach')
    vi.useRealTimers()
    window.location.hash = ''
  })

  // Acceptance test 13, on screen.
  it('adds a person without a login, enters the order and counts it', async () => {
    const user = userEvent.setup()
    renderAt('/kit')
    expect(await screen.findByRole('heading', { name: 'Kit 2027', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('0 of 2')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Person Without a Login'), 'Mara Example')
    await user.click(screen.getByRole('button', { name: 'Add Person' }))
    await user.click(await screen.findByRole('link', { name: 'Enter Order for Mara Example' }))

    expect(
      await screen.findByRole('heading', { name: 'Order for Mara Example', level: 1 }),
    ).toBeInTheDocument()
    for (const p of mockKit.products.filter((p) => p.teamKit)) {
      await user.selectOptions(screen.getByLabelText(`Size of ${p.name}`), 'M')
    }
    await user.click(screen.getByRole('button', { name: 'Add Madison Aerosuit' }))
    await user.selectOptions(screen.getByLabelText('Size of extra Madison Aerosuit'), 'S')
    await user.click(screen.getByRole('button', { name: 'Save Order' }))
    expect(await screen.findByText(/The order is saved\./)).toBeInTheDocument()

    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Kit' }))
    expect(await screen.findByText('1 of 3')).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Mara Example/ })
    expect(row).toHaveTextContent('Ordered')
    expect(row).toHaveTextContent('€80.00')
    expect(within(row).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: new RegExp(first) })).toHaveTextContent('Missing')

    await user.click(screen.getByRole('tab', { name: 'Pieces' }))
    expect(screen.getByRole('row', { name: /^Madison Aerosuit/ })).toHaveTextContent('Short by 4')
    expect(screen.getByRole('row', { name: /^Limar/ })).toHaveTextContent('No minimum set')
    expect(screen.getByRole('button', { name: 'Supplier Export' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Packing List' })).toBeEnabled()
  })

  it('moves the deadline: an earlier time closes the round and opens the export', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T10:00:00Z') })
    const user = userEvent.setup()
    renderAt('/kit')
    const input = await screen.findByLabelText('Last Minute to Order (Leipzig Time)')
    expect(input).toHaveValue('2026-12-29T23:59')
    await user.clear(input)
    await user.type(input, '2026-12-21T20:00')
    await user.click(screen.getByRole('button', { name: 'Move Deadline' }))
    expect(await screen.findByText('Closed')).toBeInTheDocument()
    expect(screen.getByText('21 December 2026, 20:00')).toBeInTheDocument()
    expect(screen.getByText(/A later time reopens orders/)).toBeInTheDocument()
  })

  it('edits a product and reports a bad price', async () => {
    const user = userEvent.setup()
    renderAt('/kit')
    await user.click(await screen.findByRole('tab', { name: 'Products' }))
    await user.click(screen.getByRole('button', { name: 'Edit Team Trucker Cap' }))
    const price = screen.getByLabelText('Price per Piece (€)')
    expect(price).toHaveValue('25.50')
    await user.clear(price)
    await user.type(price, 'free')
    await user.click(screen.getByRole('button', { name: 'Save Product' }))
    expect(price).toBeInvalid()
    await user.clear(price)
    await user.type(price, '19,90')
    await user.click(screen.getByRole('button', { name: 'Save Product' }))
    expect(await screen.findByText('€19.90')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Save Product' })).not.toBeInTheDocument()
    })
  })

  it('is closed to other staff', async () => {
    setRole('analyst')
    renderAt('/kit', { status: 'staff', email: null, role: 'analyst', mock: true })
    expect(await screen.findByText('Only the coach can see kit orders.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Kit' })).not.toBeInTheDocument()
  })
})
