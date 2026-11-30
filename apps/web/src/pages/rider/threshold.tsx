import { useState } from 'react'
import { Badge } from '@/components/ui/badge.tsx'
import { Button } from '@/components/ui/button.tsx'
import { formatEffortDuration } from '@/data/power-tests.ts'
import type { Rider, ThresholdConfidence, ThresholdStatus } from '@/data/types.ts'
import { formatDate, formatNumber } from '@/lib/format.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// The 60-day CP, W′ and FTP estimate from training data (KB §10, TODO 12.3).
// Show and track only: it does not enter ratings, rider type, CA or PA.

const STATUS_LABELS: Record<ThresholdStatus, string> = {
  ok: 'Current',
  needs_review: 'Needs Review',
  fallback: 'Carried Forward',
  stale: 'Stale',
  none: 'No Estimate',
}

const STATUS_NOTES: Record<ThresholdStatus, string | null> = {
  ok: null,
  needs_review:
    'CP changed sharply since the last estimate. Check the efforts below before using it.',
  fallback:
    'No valid fit in the last 60 days, so the last valid estimate is carried forward and reduced a little each week.',
  stale: 'The last valid estimate is too old to rely on.',
  none: 'Not enough maximal efforts in the last 60 days to fit CP.',
}

const CONFIDENCE_LABELS: Record<ThresholdConfidence, string> = {
  high: 'High Confidence',
  medium: 'Medium Confidence',
  low: 'Low Confidence',
}

export const CP_CHECK_PROMPT = 'Schedule a CP check: 3 + 12 min all-out, or the INSCYD PPD efforts.'

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function watts(w: number | null, wkg: number | null): string {
  if (w === null) return '–'
  return wkg === null
    ? `${formatNumber(w, 0)} W`
    : `${formatNumber(w, 0)} W · ${formatNumber(wkg, 2)} W/kg`
}

export function ThresholdCard({ rider }: { rider: Rider }) {
  const estimate = rider.threshold
  const [copied, setCopied] = useState(false)

  if (!estimate) {
    return (
      <Panel title="Threshold (60-Day Model)">
        <p className="text-sm text-muted-foreground">
          No estimate yet: the nightly job has not run for this rider.
        </p>
      </Panel>
    )
  }

  const note = STATUS_NOTES[estimate.status]
  const ftp = estimate.ftpW

  async function copyFtp() {
    if (ftp === null) return
    try {
      await navigator.clipboard.writeText(String(Math.round(ftp)))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Panel title="Threshold (60-Day Model)">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{STATUS_LABELS[estimate.status]}</Badge>
        {estimate.confidence && (
          <Badge variant="outline">{CONFIDENCE_LABELS[estimate.confidence]}</Badge>
        )}
        <span className="text-xs text-muted-foreground">as of {formatDate(estimate.asOf)}</span>
      </div>

      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      {(estimate.status === 'stale' || estimate.status === 'none') && (
        <p className="text-sm font-medium">{CP_CHECK_PROMPT}</p>
      )}

      {estimate.cpW !== null && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">CP</dt>
          <dd className="font-medium">{watts(estimate.cpW, estimate.cpWkg)}</dd>
          <dt className="text-muted-foreground">W′</dt>
          <dd>
            {estimate.wPrimeJ === null ? '–' : `${formatNumber(estimate.wPrimeJ / 1000, 1)} kJ`}
          </dd>
          <dt className="text-muted-foreground">FTP</dt>
          <dd className="font-medium">{watts(estimate.ftpW, estimate.ftpWkg)}</dd>
        </dl>
      )}

      {estimate.reasons.length > 0 && (
        <ul
          aria-label="Reasons"
          className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground"
        >
          {estimate.reasons.map((reason) => (
            <li key={reason}>{sentence(reason)}</li>
          ))}
        </ul>
      )}

      {estimate.efforts.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Set by{' '}
          {estimate.efforts
            .map(
              (e) =>
                `${formatEffortDuration(e.durationS)} at ${formatNumber(e.watts, 0)} W (${formatDate(e.date)})`,
            )
            .join(' and ')}
        </p>
      )}

      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">intervals.icu eFTP</dt>
          <dd>{estimate.icuEftpW === null ? '–' : `${formatNumber(estimate.icuEftpW, 0)} W`}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">intervals.icu Rolling CP</dt>
          <dd>
            {estimate.icuRollingCpW === null ? '–' : `${formatNumber(estimate.icuRollingCpW, 0)} W`}
          </dd>
        </div>
      </dl>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="xs" disabled={ftp === null} onClick={() => void copyFtp()}>
          Copy FTP
        </Button>
        {copied && (
          <span role="status" className="text-xs text-muted-foreground">
            Copied {ftp === null ? '' : `${formatNumber(ftp, 0)} W`}
          </span>
        )}
      </div>
    </Panel>
  )
}
