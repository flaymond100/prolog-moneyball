// Calendar emails (TODO 13.9, KB §12): merges each event's queued changes
// into one email per person and sends them. Called by send-event-emails,
// which pg_cron runs when an event's last change is ten minutes old.
//
// An event created and deleted in the same window sends nothing; edits that
// cancel out send nothing; the person who made every change is not emailed;
// the email switch is honoured except for mandatory events.

import { z } from 'zod'

const detailsSchema = z.object({
  title: z.string(),
  kind: z.enum(['race', 'training_camp', 'meeting', 'other']),
  start_date: z.string(),
  end_date: z.string(),
  location: z.string().nullable(),
  country: z.string().nullable(),
  status: z.enum(['planned', 'cancelled']),
  mandatory: z.boolean(),
  description: z.string().nullable(),
  hotel: z.string().nullable(),
  travel: z.string().nullable(),
  schedule: z.string().nullable(),
  other_info: z.string().nullable(),
})

export type EventDetails = z.infer<typeof detailsSchema>

export const changeRowSchema = z.object({
  id: z.number(),
  event_id: z.string(),
  action: z.enum(['created', 'updated', 'deleted']),
  before: detailsSchema.nullable(),
  after: detailsSchema.nullable(),
  changed_by: z.string().nullable(),
})

export type EventChangeRow = z.infer<typeof changeRowSchema>

export const recipientSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  is_rider: z.boolean(),
  calendar_emails: z.boolean(),
})

export type Recipient = z.infer<typeof recipientSchema>

export interface FieldChange {
  label: string
  from: string | null
  to: string | null
  /** Description and logistics: the email says added, updated or removed. */
  long: boolean
}

export type MergedChange =
  | { action: 'created'; eventId: string; details: EventDetails; actors: Set<string> }
  | { action: 'deleted'; eventId: string; details: EventDetails; actors: Set<string> }
  | {
      action: 'updated'
      eventId: string
      details: EventDetails
      previous: EventDetails
      fields: FieldChange[]
      actors: Set<string>
    }

export interface OutgoingEmail {
  to: string
  subject: string
  html: string
  text: string
}

export type SendResult = { ok: true } | { ok: false; status: number; message: string }

export interface Mailer {
  /** Sends up to 100 emails; the key makes a retry within 24 hours a no-op. */
  sendBatch(emails: OutgoingEmail[], idempotencyKey: string): Promise<SendResult>
}

export interface EventEmailStore {
  /** Unsent changes of events quiet for ten minutes, by event, oldest first. */
  readyChanges(): Promise<EventChangeRow[]>
  recipients(): Promise<Recipient[]>
  markSent(ids: number[], outcome: string): Promise<void>
}

// Labels as in the event form (apps/web/src/pages/calendar/event-form.tsx).
const KIND_NOUNS: Record<EventDetails['kind'], string> = {
  race: 'race',
  training_camp: 'training camp',
  meeting: 'meeting',
  other: 'event',
}

const KIND_LABELS: Record<EventDetails['kind'], string> = {
  race: 'Race',
  training_camp: 'Training Camp',
  meeting: 'Meeting',
  other: 'Other',
}

const LONG_FIELDS = [
  ['description', 'Description'],
  ['hotel', 'Hotel'],
  ['travel', 'Arrival and Departure'],
  ['schedule', 'Schedule'],
  ['other_info', 'Other Information'],
] as const

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function dateParts(iso: string): { day: number; month: string; year: number } {
  const [year, month, day] = iso.split('-').map(Number)
  return { day: day ?? 1, month: MONTHS[(month ?? 1) - 1] ?? '', year: year ?? 0 }
}

/** 4 April 2027; 4–6 April 2027; 30 April – 2 May 2027; 30 December 2027 – 2 January 2028. */
export function formatDateRange(start: string, end: string): string {
  const a = dateParts(start)
  const b = dateParts(end)
  if (start === end) return `${a.day} ${a.month} ${a.year}`
  if (a.year !== b.year) return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`
  return `${a.day}–${b.day} ${b.month} ${b.year}`
}

function place(d: EventDetails): string | null {
  const parts = [d.location, d.country].map((p) => p?.trim()).filter((p): p is string => !!p)
  return parts.length > 0 ? parts.join(', ') : null
}

const blank = (value: string | null): string | null => (value?.trim() ? value : null)

/** What changed between two versions of an event, in the order of the form. */
export function fieldChanges(before: EventDetails, after: EventDetails): FieldChange[] {
  const changes: FieldChange[] = []
  const short = (label: string, from: string | null, to: string | null) => {
    if (from !== to) changes.push({ label, from, to, long: false })
  }
  short('Title', before.title, after.title)
  short('Kind', KIND_LABELS[before.kind], KIND_LABELS[after.kind])
  short(
    'Dates',
    formatDateRange(before.start_date, before.end_date),
    formatDateRange(after.start_date, after.end_date),
  )
  short('Place', place(before), place(after))
  short(
    'Status',
    before.status === 'cancelled' ? 'Cancelled' : 'Planned',
    after.status === 'cancelled' ? 'Cancelled' : 'Planned',
  )
  short('Mandatory', before.mandatory ? 'Yes' : 'No', after.mandatory ? 'Yes' : 'No')
  for (const [key, label] of LONG_FIELDS) {
    const from = blank(before[key])
    const to = blank(after[key])
    if (from !== to) changes.push({ label, from, to, long: true })
  }
  return changes
}

/** One event's queued changes (oldest first) as one change, or null when nothing is left to tell. */
export function mergeEventChanges(rows: readonly EventChangeRow[]): MergedChange | null {
  const first = rows[0]
  const last = rows.at(-1)
  if (!first || !last) return null
  const eventId = first.event_id
  const actors = new Set(rows.map((r) => r.changed_by ?? ''))
  const existedBefore = first.action !== 'created'
  const existsAfter = last.action !== 'deleted'
  if (!existedBefore && !existsAfter) return null
  if (!existedBefore && last.after)
    return { action: 'created', eventId, details: last.after, actors }
  if (!existsAfter && last.before)
    return { action: 'deleted', eventId, details: last.before, actors }
  if (!first.before || !last.after) return null
  const fields = fieldChanges(first.before, last.after)
  if (fields.length === 0) return null
  return { action: 'updated', eventId, details: last.after, previous: first.before, fields, actors }
}

function isMandatory(change: MergedChange): boolean {
  return change.details.mandatory || (change.action === 'updated' && change.previous.mandatory)
}

/** Who gets the email: not the one person who made every change; the switch unless mandatory. */
export function recipientsFor(change: MergedChange, recipients: readonly Recipient[]): Recipient[] {
  const soleActor = change.actors.size === 1 ? [...change.actors][0] : undefined
  const mandatory = isMandatory(change)
  return recipients.filter((r) => r.user_id !== soleActor && (r.calendar_emails || mandatory))
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const EXCERPT = 500

function excerpt(text: string): string {
  const trimmed = text.trim()
  return trimmed.length <= EXCERPT ? trimmed : `${trimmed.slice(0, EXCERPT).trimEnd()}…`
}

function changeLine(f: FieldChange): string {
  if (f.long)
    return `${f.label}: ${f.from === null ? 'added' : f.to === null ? 'removed' : 'updated'}`
  return `${f.label}: ${f.from ?? '–'} → ${f.to ?? '–'}`
}

function subjectAndLead(change: MergedChange): { subject: string; lead: string } {
  const d = change.details
  const noun = KIND_NOUNS[d.kind]
  const when = formatDateRange(d.start_date, d.end_date)
  const mandatory = d.mandatory ? 'mandatory ' : ''
  if (change.action === 'created') {
    return {
      subject: `New ${mandatory}${noun}: ${d.title}, ${when}`,
      lead: `A new ${mandatory}${noun} is in the PROLOG calendar.`,
    }
  }
  if (change.action === 'deleted') {
    return {
      subject: `Removed: ${d.title}, ${when}`,
      lead: `This ${noun} was removed from the PROLOG calendar.`,
    }
  }
  if (d.status === 'cancelled' && change.previous.status !== 'cancelled') {
    return { subject: `Cancelled: ${d.title}, ${when}`, lead: `This ${noun} was cancelled.` }
  }
  return { subject: `Updated: ${d.title}, ${when}`, lead: `This ${noun} has changed.` }
}

/** Where the button goes: the event, or the calendar once it is deleted; riders use their portal. */
export function eventLink(change: MergedChange, recipient: Recipient, appUrl: string): string {
  const base = `${appUrl.replace(/\/+$/, '')}/#${recipient.is_rider ? '/me/calendar' : '/calendar'}`
  return change.action === 'deleted' ? base : `${base}/${change.eventId}`
}

const FOOTER =
  'You get this email because you are in the PROLOG Cycling Team calendar. ' +
  'To stop calendar emails, switch off Email Me Calendar Changes in My Profile (staff: Settings). ' +
  'Changes to mandatory events are always sent.'

export function renderEmail(
  change: MergedChange,
  recipient: Recipient,
  appUrl: string,
): OutgoingEmail {
  const d = change.details
  const { subject, lead } = subjectAndLead(change)
  const when = formatDateRange(d.start_date, d.end_date)
  const where = place(d)
  const facts = [KIND_LABELS[d.kind], when, where]
    .filter((p): p is string => p !== null)
    .join(' · ')
  const mandatory = isMandatory(change) ? 'Mandatory for the team' : null
  const lines = change.action === 'updated' ? change.fields.map(changeLine) : []
  const description =
    change.action === 'created' && blank(d.description) ? excerpt(d.description ?? '') : null
  const link = eventLink(change, recipient, appUrl)
  const button = change.action === 'deleted' ? 'Open Calendar' : 'Open Event'

  const text = [
    lead,
    '',
    d.title,
    facts,
    ...(mandatory ? [mandatory] : []),
    ...(lines.length > 0 ? ['', 'What changed:', ...lines.map((l) => `- ${l}`)] : []),
    ...(description ? ['', description] : []),
    '',
    `${button}: ${link}`,
    '',
    FOOTER,
  ].join('\n')

  const p = (style: string, body: string) => `<p style="margin:0 0 12px;${style}">${body}</p>`
  const html = [
    '<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f4f1ff;font-family:Inter,Helvetica,Arial,sans-serif;color:#17151f">',
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;padding:24px">',
    p('font-size:14px;color:#5b5670', escapeHtml(lead)),
    `<h1 style="margin:0 0 6px;font-size:20px;line-height:1.3">${escapeHtml(d.title)}</h1>`,
    p('font-size:14px;color:#5b5670', escapeHtml(facts)),
    mandatory ? p('font-size:13px;font-weight:600;color:#9a5b00', escapeHtml(mandatory)) : '',
    lines.length > 0
      ? `<p style="margin:16px 0 6px;font-size:14px;font-weight:600">What changed</p><ul style="margin:0 0 12px;padding-left:20px;font-size:14px;line-height:1.5">${lines
          .map((l) => `<li>${escapeHtml(l)}</li>`)
          .join('')}</ul>`
      : '',
    description
      ? p('font-size:14px;line-height:1.5;white-space:pre-line', escapeHtml(description))
      : '',
    `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6250d6;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px">${button}</a></p>`,
    p('font-size:12px;color:#7a7590;line-height:1.5', escapeHtml(FOOTER)),
    '</div></body></html>',
  ].join('')

  return { to: recipient.email, subject, html, text }
}

const BATCH_SIZE = 100

export interface RunResult {
  /** Events with changes ready this run. */
  events: number
  emails: number
  /** Events marked done without an email (no net change, nobody to email). */
  skipped: number
  /** Events left unsent for the next run. */
  failed: number
  errors: string[]
}

export async function runSendEventEmails(deps: {
  store: EventEmailStore
  mailer: Mailer
  appUrl: string
  /** Pause between Resend calls, to stay under its request rate. */
  pauseMs?: number
}): Promise<RunResult> {
  const result: RunResult = { events: 0, emails: 0, skipped: 0, failed: 0, errors: [] }
  const rows = await deps.store.readyChanges()
  if (rows.length === 0) return result

  const byEvent = new Map<string, EventChangeRow[]>()
  for (const row of rows) {
    const list = byEvent.get(row.event_id)
    if (list) list.push(row)
    else byEvent.set(row.event_id, [row])
  }
  result.events = byEvent.size
  const recipients = await deps.store.recipients()
  let calls = 0

  for (const [eventId, changes] of byEvent) {
    const ids = changes.map((c) => c.id)
    const merged = mergeEventChanges(changes)
    if (!merged) {
      await deps.store.markSent(ids, 'nothing to send: no net change')
      result.skipped++
      continue
    }
    const to = recipientsFor(merged, recipients)
    if (to.length === 0) {
      await deps.store.markSent(ids, 'nothing to send: nobody to email')
      result.skipped++
      continue
    }
    const emails = to.map((r) => renderEmail(merged, r, deps.appUrl))
    let sent = 0
    let failure: Extract<SendResult, { ok: false }> | null = null
    for (let i = 0; i < emails.length; i += BATCH_SIZE) {
      if (calls > 0 && deps.pauseMs) await new Promise((r) => setTimeout(r, deps.pauseMs))
      calls++
      const batch = emails.slice(i, i + BATCH_SIZE)
      const outcome = await deps.mailer.sendBatch(
        batch,
        `event-${eventId}-${ids.at(-1) ?? 0}-${i / BATCH_SIZE}`,
      )
      if (!outcome.ok) {
        failure = outcome
        break
      }
      sent += batch.length
    }
    if (failure) {
      result.failed++
      result.errors.push(`${eventId}: ${failure.status} ${failure.message}`)
      // Rate limit or daily quota: the rest waits for the next run.
      if (failure.status === 429) break
      continue
    }
    await deps.store.markSent(ids, `sent to ${sent}`)
    result.emails += sent
  }
  return result
}
