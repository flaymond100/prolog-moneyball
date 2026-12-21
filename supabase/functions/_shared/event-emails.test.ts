import { describe, expect, it } from 'vitest'
import {
  type EventChangeRow,
  type EventDetails,
  type EventEmailStore,
  eventLink,
  fieldChanges,
  formatDateRange,
  type Mailer,
  mergeEventChanges,
  type OutgoingEmail,
  type Recipient,
  recipientsFor,
  renderEmail,
  runSendEventEmails,
  type SendResult,
} from './event-emails.ts'

const COACH = 'u-coach'
const RACE: EventDetails = {
  title: 'Spring Classic',
  kind: 'race',
  start_date: '2027-04-04',
  end_date: '2027-04-04',
  location: 'Leipzig',
  country: 'Germany',
  status: 'planned',
  mandatory: false,
  description: null,
  hotel: null,
  travel: null,
  schedule: null,
  other_info: null,
}

let nextId = 1
function row(
  action: EventChangeRow['action'],
  before: EventDetails | null,
  after: EventDetails | null,
  changedBy: string | null = COACH,
  eventId = 'e1',
): EventChangeRow {
  return { id: nextId++, event_id: eventId, action, before, after, changed_by: changedBy }
}

const coach: Recipient = {
  user_id: COACH,
  email: 'coach@test.local',
  is_rider: false,
  calendar_emails: true,
}
const staff: Recipient = {
  user_id: 'u-viewer',
  email: 'viewer@test.local',
  is_rider: false,
  calendar_emails: true,
}
const rider: Recipient = {
  user_id: 'u-anna',
  email: 'anna@test.local',
  is_rider: true,
  calendar_emails: true,
}
const switchedOff: Recipient = {
  user_id: 'u-off',
  email: 'off@test.local',
  is_rider: true,
  calendar_emails: false,
}
const people = [coach, staff, rider, switchedOff]

describe('formatDateRange', () => {
  it('writes dates the British way, sharing month and year where it can', () => {
    expect(formatDateRange('2027-04-04', '2027-04-04')).toBe('4 April 2027')
    expect(formatDateRange('2027-04-04', '2027-04-06')).toBe('4–6 April 2027')
    expect(formatDateRange('2027-04-30', '2027-05-02')).toBe('30 April – 2 May 2027')
    expect(formatDateRange('2027-12-30', '2028-01-02')).toBe('30 December 2027 – 2 January 2028')
  })
})

describe('fieldChanges', () => {
  it('lists short fields old → new and long fields as changed', () => {
    const after: EventDetails = {
      ...RACE,
      title: 'Spring Classic Leipzig',
      kind: 'training_camp',
      end_date: '2027-04-06',
      location: 'Markkleeberg',
      country: null,
      status: 'cancelled',
      mandatory: true,
      description: 'Bring spare wheels',
      hotel: 'Hotel Fürstenhof',
    }
    expect(
      fieldChanges(
        { ...RACE, travel: 'Bus at 7', schedule: 'Start 10:00' },
        { ...after, schedule: 'Start 11:00' },
      ),
    ).toEqual([
      { label: 'Title', from: 'Spring Classic', to: 'Spring Classic Leipzig', long: false },
      { label: 'Kind', from: 'Race', to: 'Training Camp', long: false },
      { label: 'Dates', from: '4 April 2027', to: '4–6 April 2027', long: false },
      { label: 'Place', from: 'Leipzig, Germany', to: 'Markkleeberg', long: false },
      { label: 'Status', from: 'Planned', to: 'Cancelled', long: false },
      { label: 'Mandatory', from: 'No', to: 'Yes', long: false },
      { label: 'Description', from: null, to: 'Bring spare wheels', long: true },
      { label: 'Hotel', from: null, to: 'Hotel Fürstenhof', long: true },
      { label: 'Arrival and Departure', from: 'Bus at 7', to: null, long: true },
      { label: 'Schedule', from: 'Start 10:00', to: 'Start 11:00', long: true },
    ])
  })

  it('treats blank text as empty and finds no change between equal events', () => {
    expect(fieldChanges({ ...RACE, hotel: '  ' }, RACE)).toEqual([])
    expect(
      fieldChanges(
        { ...RACE, location: null, country: null },
        { ...RACE, location: '', country: null },
      ),
    ).toEqual([])
  })
})

describe('mergeEventChanges', () => {
  it('returns null for no rows', () => {
    expect(mergeEventChanges([])).toBeNull()
  })

  it('makes a create followed by edits one created change with the latest details', () => {
    const edited = { ...RACE, title: 'Spring Classic Leipzig' }
    const merged = mergeEventChanges([row('created', null, RACE), row('updated', RACE, edited)])
    expect(merged).toMatchObject({ action: 'created', eventId: 'e1', details: edited })
  })

  it('sends nothing for an event created and deleted in the same window', () => {
    expect(mergeEventChanges([row('created', null, RACE), row('deleted', RACE, null)])).toBeNull()
  })

  it('keeps the last details of a deleted event', () => {
    const edited = { ...RACE, title: 'Renamed' }
    const merged = mergeEventChanges([row('updated', RACE, edited), row('deleted', edited, null)])
    expect(merged).toMatchObject({ action: 'deleted', details: edited })
  })

  it('compares the first before with the last after', () => {
    const one = { ...RACE, title: 'Typo' }
    const two = { ...RACE, title: 'Spring Classic', hotel: 'Hotel A' }
    const merged = mergeEventChanges([row('updated', RACE, one), row('updated', one, two)])
    expect(merged?.action).toBe('updated')
    expect(merged?.action === 'updated' && merged.fields.map((f) => f.label)).toEqual(['Hotel'])
  })

  it('sends nothing when the edits cancel out', () => {
    const typo = { ...RACE, title: 'Typo' }
    expect(mergeEventChanges([row('updated', RACE, typo), row('updated', typo, RACE)])).toBeNull()
  })

  it('returns null for rows without the details it needs', () => {
    expect(mergeEventChanges([row('updated', null, RACE)])).toBeNull()
  })
})

describe('recipientsFor', () => {
  const created = mergeEventChanges([row('created', null, RACE)])

  it('leaves out the person who made every change and anyone with the switch off', () => {
    expect(created && recipientsFor(created, people).map((r) => r.user_id)).toEqual([
      'u-viewer',
      'u-anna',
    ])
  })

  it('emails the one who made a change when someone else changed it too', () => {
    const merged = mergeEventChanges([
      row('created', null, RACE),
      row('updated', RACE, { ...RACE, hotel: 'H' }, 'u-viewer'),
    ])
    expect(merged && recipientsFor(merged, people).map((r) => r.user_id)).toEqual([
      COACH,
      'u-viewer',
      'u-anna',
    ])
  })

  it('emails everyone but the author about a mandatory event, switch or not', () => {
    const mandatory = mergeEventChanges([row('created', null, { ...RACE, mandatory: true })])
    expect(mandatory && recipientsFor(mandatory, people).map((r) => r.user_id)).toEqual([
      'u-viewer',
      'u-anna',
      'u-off',
    ])
  })

  it('counts an event that stops being mandatory as mandatory', () => {
    const merged = mergeEventChanges([row('updated', { ...RACE, mandatory: true }, RACE, null)])
    expect(merged && recipientsFor(merged, people)).toHaveLength(4)
  })
})

describe('renderEmail', () => {
  const APP = 'https://app.prolog-cycling.com/'

  it('announces a new event with its facts, description and a link for riders', () => {
    const merged = mergeEventChanges([
      row('created', null, { ...RACE, mandatory: true, description: 'Team kit <b>only</b>' }),
    ])
    if (!merged) throw new Error('expected a change')
    const email = renderEmail(merged, rider, APP)
    expect(email.to).toBe('anna@test.local')
    expect(email.subject).toBe('New mandatory race: Spring Classic, 4 April 2027')
    expect(email.text).toContain('Race · 4 April 2027 · Leipzig, Germany')
    expect(email.text).toContain('Mandatory for the team')
    expect(email.text).toContain('Team kit <b>only</b>')
    expect(email.text).toContain('Open Event: https://app.prolog-cycling.com/#/me/calendar/e1')
    expect(email.html).toContain('Team kit &lt;b&gt;only&lt;/b&gt;')
    expect(email.html).not.toContain('<b>only</b>')
  })

  it('shortens a long description', () => {
    const merged = mergeEventChanges([
      row('created', null, { ...RACE, description: 'x'.repeat(600) }),
    ])
    if (!merged) throw new Error('expected a change')
    expect(renderEmail(merged, staff, APP).text).toContain(`${'x'.repeat(500)}…`)
  })

  it('lists what changed and links staff to the staff calendar', () => {
    const merged = mergeEventChanges([
      row('updated', RACE, {
        ...RACE,
        start_date: '2027-04-05',
        end_date: '2027-04-06',
        hotel: 'Hotel A',
      }),
    ])
    if (!merged) throw new Error('expected a change')
    const email = renderEmail(merged, staff, APP)
    expect(email.subject).toBe('Updated: Spring Classic, 5–6 April 2027')
    expect(email.text).toContain('- Dates: 4 April 2027 → 5–6 April 2027')
    expect(email.text).toContain('- Hotel: added')
    expect(email.text).toContain('Open Event: https://app.prolog-cycling.com/#/calendar/e1')
    expect(email.text).not.toContain('Mandatory for the team')
    expect(email.html).toContain('<li>Hotel: added</li>')
  })

  it('says removed and updated for long fields, and – for an empty short field', () => {
    const merged = mergeEventChanges([
      row(
        'updated',
        { ...RACE, hotel: 'A', travel: 'B' },
        { ...RACE, location: null, country: null, travel: 'C' },
      ),
    ])
    if (!merged) throw new Error('expected a change')
    const { text } = renderEmail(merged, staff, APP)
    expect(text).toContain('- Place: Leipzig, Germany → –')
    expect(text).toContain('- Hotel: removed')
    expect(text).toContain('- Arrival and Departure: updated')
  })

  it('calls a cancellation a cancellation', () => {
    const merged = mergeEventChanges([row('updated', RACE, { ...RACE, status: 'cancelled' })])
    if (!merged) throw new Error('expected a change')
    expect(renderEmail(merged, staff, APP).subject).toBe('Cancelled: Spring Classic, 4 April 2027')
  })

  it('links a deleted event to the calendar', () => {
    const merged = mergeEventChanges([
      row('deleted', { ...RACE, kind: 'meeting', location: null, country: null }, null),
    ])
    if (!merged) throw new Error('expected a change')
    const email = renderEmail(merged, rider, APP)
    expect(email.subject).toBe('Removed: Spring Classic, 4 April 2027')
    expect(email.text).toContain('This meeting was removed from the PROLOG calendar.')
    expect(email.text).toContain('Meeting · 4 April 2027\n')
    expect(email.text).toContain('Open Calendar: https://app.prolog-cycling.com/#/me/calendar\n')
    expect(eventLink(merged, staff, 'https://example.com')).toBe('https://example.com/#/calendar')
  })

  it('names other events plainly', () => {
    const merged = mergeEventChanges([row('created', null, { ...RACE, kind: 'other' })])
    if (!merged) throw new Error('expected a change')
    expect(renderEmail(merged, staff, APP).subject).toBe('New event: Spring Classic, 4 April 2027')
  })
})

class FakeStore implements EventEmailStore {
  marked: { ids: number[]; outcome: string }[] = []
  constructor(
    private readonly rows: EventChangeRow[],
    private readonly people: Recipient[] = [],
  ) {}
  readyChanges() {
    return Promise.resolve(this.rows)
  }
  recipients() {
    return Promise.resolve(this.people)
  }
  markSent(ids: number[], outcome: string) {
    this.marked.push({ ids, outcome })
    return Promise.resolve()
  }
}

class FakeMailer implements Mailer {
  calls: { emails: OutgoingEmail[]; key: string }[] = []
  constructor(private readonly results: SendResult[] = []) {}
  sendBatch(emails: OutgoingEmail[], key: string) {
    this.calls.push({ emails, key })
    return Promise.resolve(this.results.shift() ?? { ok: true as const })
  }
}

describe('runSendEventEmails', () => {
  it('does nothing when no change is ready', async () => {
    const mailer = new FakeMailer()
    const result = await runSendEventEmails({
      store: new FakeStore([]),
      mailer,
      appUrl: 'https://x',
    })
    expect(result).toEqual({ events: 0, emails: 0, skipped: 0, failed: 0, errors: [] })
    expect(mailer.calls).toEqual([])
  })

  it('sends one email per person per event and marks the changes sent', async () => {
    const rows = [
      row('created', null, RACE, COACH, 'e1'),
      row('updated', RACE, { ...RACE, hotel: 'H' }, COACH, 'e1'),
      row('created', null, { ...RACE, title: 'Camp' }, COACH, 'e2'),
      row('deleted', RACE, null, COACH, 'e2'),
      row('updated', RACE, { ...RACE, title: 'Other' }, COACH, 'e3'),
    ]
    const store = new FakeStore(rows, people)
    const mailer = new FakeMailer()
    const result = await runSendEventEmails({ store, mailer, appUrl: 'https://x', pauseMs: 1 })
    expect(result).toEqual({ events: 3, emails: 4, skipped: 1, failed: 0, errors: [] })
    expect(mailer.calls.map((c) => c.emails.map((e) => e.to))).toEqual([
      ['viewer@test.local', 'anna@test.local'],
      ['viewer@test.local', 'anna@test.local'],
    ])
    expect(mailer.calls[0]?.key).toBe(`event-e1-${rows[1]?.id}-0`)
    expect(store.marked).toEqual([
      { ids: [rows[0]?.id, rows[1]?.id], outcome: 'sent to 2' },
      { ids: [rows[2]?.id, rows[3]?.id], outcome: 'nothing to send: no net change' },
      { ids: [rows[4]?.id], outcome: 'sent to 2' },
    ])
  })

  it('marks a change with nobody to email', async () => {
    const store = new FakeStore([row('created', null, RACE)], [coach])
    const result = await runSendEventEmails({
      store,
      mailer: new FakeMailer(),
      appUrl: 'https://x',
    })
    expect(result.skipped).toBe(1)
    expect(store.marked[0]?.outcome).toBe('nothing to send: nobody to email')
  })

  it('sends in batches of 100', async () => {
    const crowd = Array.from({ length: 150 }, (_, i): Recipient => ({
      user_id: `u${i}`,
      email: `r${i}@test.local`,
      is_rider: true,
      calendar_emails: true,
    }))
    const store = new FakeStore([row('created', null, RACE)], crowd)
    const mailer = new FakeMailer()
    const result = await runSendEventEmails({ store, mailer, appUrl: 'https://x' })
    expect(mailer.calls.map((c) => c.emails.length)).toEqual([100, 50])
    expect(mailer.calls.map((c) => c.key.slice(-2))).toEqual(['-0', '-1'])
    expect(result.emails).toBe(150)
    expect(store.marked[0]?.outcome).toBe('sent to 150')
  })

  it('leaves a failed event for the next run and goes on with the rest', async () => {
    const rows = [row('created', null, RACE, COACH, 'e1'), row('created', null, RACE, COACH, 'e2')]
    const store = new FakeStore(rows, people)
    const mailer = new FakeMailer([{ ok: false, status: 422, message: 'Invalid to' }])
    const result = await runSendEventEmails({ store, mailer, appUrl: 'https://x' })
    expect(result).toMatchObject({
      events: 2,
      emails: 2,
      failed: 1,
      errors: ['e1: 422 Invalid to'],
    })
    expect(store.marked.map((m) => m.ids)).toEqual([[rows[1]?.id]])
  })

  it('stops at a rate limit or the daily quota', async () => {
    const rows = [row('created', null, RACE, COACH, 'e1'), row('created', null, RACE, COACH, 'e2')]
    const store = new FakeStore(rows, people)
    const mailer = new FakeMailer([{ ok: false, status: 429, message: 'Daily quota exceeded' }])
    const result = await runSendEventEmails({ store, mailer, appUrl: 'https://x' })
    expect(result).toMatchObject({ failed: 1, emails: 0 })
    expect(mailer.calls).toHaveLength(1)
    expect(store.marked).toEqual([])
  })
})
