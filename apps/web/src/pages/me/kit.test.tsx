import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AuthState } from '@/auth/auth-context.ts'
import { mockKit, resetMockKit } from '@/data/kit-mock.ts'
import type { KitOrder } from '@/data/kit-order.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { renderAt } from '@/test/render-app.tsx'

const RIDER: AuthState = {
  status: 'rider',
  email: 'rider@example.com',
  athleteId: MOCK_RIDERS[0]?.id ?? '',
}

const TEAM = [
  'Reactive Jersey',
  'Vest Plus',
  'X Print Bib Shorts',
  'Vortex Dusk Socks',
  'Limar Air Atlas UAP Helmet',
]

async function chooseTeamKit(user: UserEvent, names = TEAM) {
  for (const name of names) {
    await user.selectOptions(await screen.findByLabelText(`Size of ${name}`), 'M')
  }
}

describe('Kit in the rider portal', () => {
  afterEach(() => {
    resetMockKit()
    window.location.hash = ''
  })

  it('saves five sizes and no extras: Nothing to Pay', async () => {
    const user = userEvent.setup()
    renderAt('/me/kit', RIDER)
    expect(await screen.findByText('You have not ordered yet.')).toBeInTheDocument()
    expect(screen.getByText('29 December 2026, 23:59')).toBeInTheDocument()
    expect(screen.getByText(/Please do not transfer money yet\./)).toBeInTheDocument()
    expect(screen.getByText(/Only a saved order counts\./)).toBeInTheDocument()

    await chooseTeamKit(user)
    await user.selectOptions(screen.getByLabelText('Leg Length of X Print Bib Shorts'), '+4 cm')
    expect(screen.getByText(/You have changes that are not saved yet\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save Order' }))

    expect(await screen.findByText(/The order is saved\./)).toBeInTheDocument()
    const panel = screen.getByRole('region', { name: 'Your Order' })
    expect(within(panel).getByText('Nothing to Pay')).toBeInTheDocument()
    expect(within(panel).getByText('€0.00')).toBeInTheDocument()
    expect(mockKit.orders[0]?.lines).toHaveLength(5)
    expect(mockKit.orders[0]?.lines.find((l) => l.productId === 'mock-bibs')?.legCm).toBe(4)
  })

  it('adds extra kit, shows the total and reopens the saved order', async () => {
    const user = userEvent.setup()
    renderAt('/me/kit', RIDER)
    await chooseTeamKit(user)
    await user.click(screen.getByRole('button', { name: 'Add Reactive Jersey' }))
    await user.selectOptions(screen.getByLabelText('Size of extra Reactive Jersey'), 'S')
    await user.click(screen.getByRole('button', { name: 'One More Reactive Jersey' }))
    // One size only: nothing to choose.
    await user.click(screen.getByRole('button', { name: 'Add Team Trucker Cap' }))
    expect(screen.getByText('€105.50')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save Order' }))

    const panel = screen.getByRole('region', { name: 'Your Order' })
    expect(await within(panel).findByText('€105.50')).toBeInTheDocument()
    expect(within(panel).getByText('Not Final Yet')).toBeInTheDocument()

    // The form now holds the saved order; removing an extra and saving replaces it.
    expect(await screen.findByText(/The order is saved\./)).toBeInTheDocument()
    expect(screen.getByLabelText('Size of extra Reactive Jersey')).toHaveValue('S')
    await user.click(screen.getByRole('button', { name: 'Remove Extra Reactive Jersey' }))
    await user.click(screen.getByRole('button', { name: 'Save Order' }))
    expect(await within(panel).findByText('€25.50')).toBeInTheDocument()
    expect(mockKit.orders).toHaveLength(1)
  })

  it('refuses to save while a team kit size is missing', async () => {
    const user = userEvent.setup()
    renderAt('/me/kit', RIDER)
    await chooseTeamKit(user, TEAM.slice(0, 4))
    await user.click(screen.getByRole('button', { name: 'Save Order' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose a size for every team kit item. Missing: Limar Air Atlas UAP Helmet.',
    )
    expect(screen.getByLabelText('Size of Limar Air Atlas UAP Helmet')).toBeInvalid()
    expect(mockKit.orders).toHaveLength(0)
  })

  it('is read only once the round has closed', async () => {
    resetMockKit()
    const participantId = mockKit.participants[0]?.id ?? ''
    resetMockKit({
      round: { ...mockKit.round, status: 'closed' },
      orders: [
        {
          id: 'o',
          participantId,
          savedAt: '2026-12-22T13:03:00Z',
          amountDueCents: 8000,
          paymentStatus: 'not_final',
          lines: [
            {
              productId: 'mock-bibs',
              teamKit: true,
              size: 'S',
              legCm: 2,
              quantity: 1,
              unitPriceCents: 0,
              cancelled: false,
            },
            {
              productId: 'mock-jersey',
              teamKit: false,
              size: 'M',
              legCm: 0,
              quantity: 2,
              unitPriceCents: 4000,
              cancelled: false,
            },
          ],
        },
      ],
    })
    renderAt('/me/kit', RIDER)
    expect(
      await screen.findByText(
        'Orders closed on 29 December 2026. Ask the coach if something is wrong.',
      ),
    ).toBeInTheDocument()
    const panel = screen.getByRole('region', { name: 'Your Order' })
    expect(within(panel).getByText(/1 × X Print Bib Shorts/)).toHaveTextContent('· S · +2 cm')
    expect(within(panel).getByText(/2 × Reactive Jersey/)).toHaveTextContent('· M')
    expect(within(panel).getByText('22 December 2026, 14:03')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Order' })).not.toBeInTheDocument()
  })

  // Acceptance tests 18 and 19, on screen.
  it('shows a cancelled line and how to pay once confirmed, and nothing to pay without an amount', async () => {
    const participantId = mockKit.participants[0]?.id ?? ''
    const line = { teamKit: false, size: 'M', legCm: 0, unitPriceCents: 8000, cancelled: true }
    const order: KitOrder = {
      id: 'o',
      participantId,
      savedAt: '2026-12-22T13:03:00Z',
      amountDueCents: 2550,
      paymentStatus: 'to_pay',
      lines: [
        { ...line, productId: 'mock-suit', quantity: 1 },
        {
          ...line,
          productId: 'mock-cap',
          size: 'One size',
          quantity: 1,
          unitPriceCents: 2550,
          cancelled: false,
        },
      ],
    }
    resetMockKit({
      round: { ...mockKit.round, status: 'confirmed' },
      orders: [order],
      paymentDetails: { accountHolder: 'Example Team', iban: 'DE89370400440532013000' },
    })
    const { unmount } = renderAt('/me/kit', RIDER)
    const pay = await screen.findByRole('region', { name: 'How to Pay' })
    expect(await within(pay).findByText('€25.50')).toBeInTheDocument()
    expect(pay).toHaveTextContent('12 January 2027')
    expect(pay).toHaveTextContent('Example Team')
    expect(pay).toHaveTextContent('DE89 3704 0044 0532 0130 00')
    expect(pay).toHaveTextContent(`KIT27 ${MOCK_RIDERS[0]?.name ?? ''}`)
    expect(screen.getByText('Cancelled: not enough orders')).toBeInTheDocument()
    expect(screen.queryByText(/Please do not transfer money yet/)).not.toBeInTheDocument()
    unmount()

    resetMockKit({
      ...mockKit,
      orders: [{ ...order, amountDueCents: 0, paymentStatus: 'nothing_to_pay' }],
    })
    renderAt('/me/kit', RIDER)
    expect(await screen.findByText('Nothing to Pay')).toBeInTheDocument()
    expect(screen.queryByText(/DE89/)).not.toBeInTheDocument()
  })

  it('tells a rider who is not a participant', async () => {
    resetMockKit({ participants: [] })
    renderAt('/me/kit', RIDER)
    expect(
      await screen.findByText('You are not part of this kit order. Ask the coach.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Order' })).not.toBeInTheDocument()
  })
})
