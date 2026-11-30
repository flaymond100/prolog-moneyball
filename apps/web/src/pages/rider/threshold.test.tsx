import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import type { Rider, ThresholdEstimate, ThresholdStatus } from '@/data/types.ts'
import { CP_CHECK_PROMPT, ThresholdCard } from '@/pages/rider/threshold.tsx'

function baseRider(): Rider {
  const rider = MOCK_RIDERS[0]
  if (!rider) throw new Error('The mock squad has no riders')
  return rider
}

const OK: ThresholdEstimate = {
  asOf: '2026-11-30',
  status: 'ok',
  confidence: 'high',
  cpW: 240,
  cpWkg: 4.0,
  wPrimeJ: 15000,
  ftpW: 247.1,
  ftpWkg: 4.12,
  efforts: [
    { activityId: 'r1', date: '2026-11-20', durationS: 180, watts: 323 },
    { activityId: 'r2', date: '2026-11-22', durationS: 1200, watts: 252 },
  ],
  reasons: [],
  icuEftpW: 236,
  icuRollingCpW: 238,
}

function renderWith(threshold: Partial<ThresholdEstimate> | null) {
  const rider: Rider = {
    ...baseRider(),
    threshold: threshold === null ? null : { ...OK, ...threshold },
  }
  return render(<ThresholdCard rider={rider} />)
}

describe('ThresholdCard', () => {
  it('ok: CP, W′ and FTP with the efforts that set them and intervals.icu for comparison', () => {
    renderWith({})
    expect(screen.getByRole('heading', { name: 'Threshold (60-Day Model)' })).toBeInTheDocument()
    expect(screen.getByText('Current')).toBeInTheDocument()
    expect(screen.getByText('High Confidence')).toBeInTheDocument()
    expect(screen.getByText('240 W · 4.00 W/kg')).toBeInTheDocument()
    expect(screen.getByText('15.0 kJ')).toBeInTheDocument()
    expect(screen.getByText(/Set by 3 min at 323 W/)).toBeInTheDocument()
    expect(screen.getByText('236 W')).toBeInTheDocument()
    expect(screen.getByText('238 W')).toBeInTheDocument()
    expect(screen.queryByText(CP_CHECK_PROMPT)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Reasons' })).not.toBeInTheDocument()
  })

  it('needs review: values with a warning and the reason', () => {
    renderWith({ status: 'needs_review', reasons: ['CP changed more than 8% in under 14 days'] })
    expect(screen.getByText('Needs Review')).toBeInTheDocument()
    expect(screen.getByText(/CP changed sharply/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Reasons' })).toHaveTextContent(
      'CP changed more than 8% in under 14 days',
    )
  })

  it('fallback: carried forward at low confidence, with the failed gates', () => {
    renderWith({
      status: 'fallback',
      confidence: 'low',
      cpWkg: null,
      ftpWkg: null,
      reasons: ['efforts too close in duration', 'no body mass'],
    })
    expect(screen.getByText('Carried Forward')).toBeInTheDocument()
    expect(screen.getByText('Low Confidence')).toBeInTheDocument()
    expect(screen.getByText('240 W')).toBeInTheDocument()
    expect(screen.getByText('Efforts too close in duration')).toBeInTheDocument()
    expect(screen.queryByText(CP_CHECK_PROMPT)).not.toBeInTheDocument()
  })

  it.each<ThresholdStatus>(['stale', 'none'])('%s: prompts a CP check', (status) => {
    renderWith(
      status === 'none'
        ? {
            status,
            confidence: null,
            cpW: null,
            cpWkg: null,
            wPrimeJ: null,
            ftpW: null,
            ftpWkg: null,
            efforts: [],
            icuEftpW: null,
            icuRollingCpW: null,
            reasons: ['not enough efforts'],
          }
        : { status, confidence: 'low' },
    )
    expect(screen.getByText(CP_CHECK_PROMPT)).toBeInTheDocument()
    if (status === 'none') {
      expect(screen.getByText('No Estimate')).toBeInTheDocument()
      expect(screen.queryByText('CP')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Copy FTP' })).toBeDisabled()
    } else {
      expect(screen.getByText('Stale')).toBeInTheDocument()
    }
  })

  it('without an estimate yet', () => {
    renderWith(null)
    expect(screen.getByText(/No estimate yet/)).toBeInTheDocument()
  })

  it('copies FTP in whole watts', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    renderWith({})
    await user.click(screen.getByRole('button', { name: 'Copy FTP' }))
    expect(writeText).toHaveBeenCalledWith('247')
    expect(await screen.findByRole('status')).toHaveTextContent('Copied 247 W')
  })
})
