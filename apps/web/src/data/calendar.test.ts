import { describe, expect, it } from 'vitest'
import {
  defaultTakesSignUps,
  formatDateRange,
  matchesView,
  isPast,
  leipzigToday,
  monthLabel,
  openForRiders,
  signUpNote,
  type CalendarEvent,
} from '@/data/calendar.ts'
import { eventSchema } from '@/data/calendar-schema.ts'
import { splitLinks } from '@/lib/links.ts'
import { slugify } from '@/lib/slug.ts'

const event = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e1',
  kind: 'race',
  title: 'Race',
  startDate: '2027-03-10',
  endDate: '2027-03-10',
  location: null,
  country: null,
  raceCategory: null,
  website: null,
  status: 'planned',
  description: null,
  takesSignUps: true,
  hotel: null,
  travel: null,
  schedule: null,
  otherInfo: null,
  onWebsite: false,
  publicSlug: null,
  publicType: null,
  publicFacts: null,
  publicNote: null,
  mandatory: false,
  teamEvent: true,
  proposedBy: null,
  updatedAt: '2027-01-01T00:00:00Z',
  ...over,
})

describe('formatDateRange', () => {
  it('writes dates in house style', () => {
    expect(formatDateRange('2027-03-12', '2027-03-12')).toBe('12 March 2027')
    expect(formatDateRange('2027-01-10', '2027-01-20')).toBe('10–20 January 2027')
    expect(formatDateRange('2027-02-28', '2027-03-02')).toBe('28 February – 2 March 2027')
    expect(formatDateRange('2026-12-30', '2027-01-03')).toBe('30 December 2026 – 3 January 2027')
    expect(monthLabel('2027-03-12')).toBe('March 2027')
  })
})

describe('leipzigToday', () => {
  it('is the date in Leipzig, not UTC', () => {
    // 23:30 UTC on 31 December is already 1 January in Leipzig.
    expect(leipzigToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
    expect(leipzigToday(new Date('2027-06-15T10:00:00Z'))).toBe('2027-06-15')
  })
})

describe('openForRiders', () => {
  const today = '2027-03-09'
  it('is open until the day before the start', () => {
    expect(openForRiders(event({}), today)).toBe(true)
    expect(openForRiders(event({ startDate: '2027-03-09', endDate: '2027-03-09' }), today)).toBe(
      false,
    )
  })
  it('is closed without sign-ups or when cancelled', () => {
    expect(openForRiders(event({ takesSignUps: false }), today)).toBe(false)
    expect(openForRiders(event({ status: 'cancelled' }), today)).toBe(false)
  })
  it('says why', () => {
    expect(signUpNote(event({}), today)).toBe('Riders can sign up or withdraw until 9 March 2027.')
    expect(signUpNote(event({ takesSignUps: false }), today)).toBe('This event takes no sign-ups.')
    expect(signUpNote(event({ status: 'cancelled' }), today)).toBe(
      'Cancelled: sign-ups are closed.',
    )
    expect(signUpNote(event({}), '2027-03-10')).toBe('Sign-ups are closed.')
  })
})

describe('isPast and defaults', () => {
  it('counts an event as past after its last day', () => {
    expect(isPast(event({ endDate: '2027-03-12' }), '2027-03-12')).toBe(false)
    expect(isPast(event({ endDate: '2027-03-12' }), '2027-03-13')).toBe(true)
  })
  it('takes sign-ups for races and camps only by default', () => {
    expect(defaultTakesSignUps('race')).toBe(true)
    expect(defaultTakesSignUps('training_camp')).toBe(true)
    expect(defaultTakesSignUps('meeting')).toBe(false)
    expect(defaultTakesSignUps('other')).toBe(false)
  })
})

describe('splitLinks', () => {
  it('finds http(s) links and leaves the rest as text', () => {
    expect(splitLinks('Hotel: https://example.com/h?x=1. Call us.')).toEqual([
      { text: 'Hotel: ' },
      { text: 'https://example.com/h?x=1', href: 'https://example.com/h?x=1' },
      { text: '. Call us.' },
    ])
  })
  it('does not turn other schemes into links', () => {
    expect(splitLinks('javascript:alert(1) <b>x</b>')).toEqual([
      { text: 'javascript:alert(1) <b>x</b>' },
    ])
  })
})

describe('eventSchema', () => {
  const valid = {
    kind: 'race',
    title: ' Kriterium ',
    startDate: '2027-03-10',
    endDate: '2027-03-10',
    location: '',
    country: '',
    raceCategory: '1.2',
    website: '',
    status: 'planned',
    description: '',
    takesSignUps: true,
    hotel: '',
    travel: '',
    schedule: '',
    otherInfo: '',
    onWebsite: false,
    publicSlug: '',
    publicType: '',
    publicFacts: '',
    publicNote: '',
    mandatory: false,
  }
  it('trims and turns empty text into null', () => {
    const parsed = eventSchema.parse(valid)
    expect(parsed.title).toBe('Kriterium')
    expect(parsed.location).toBeNull()
  })
  it('explains what is wrong', () => {
    const result = eventSchema.safeParse({
      ...valid,
      title: '  ',
      endDate: '2027-03-09',
      website: 'example.com',
    })
    expect(result.success).toBe(false)
    const messages = result.error?.issues.map((i) => i.message)
    expect(messages).toEqual(
      expect.arrayContaining([
        'Give the event a title.',
        'The website must start with https:// or http://.',
      ]),
    )
  })
  it('refuses an end before the start', () => {
    const result = eventSchema.safeParse({ ...valid, endDate: '2027-03-09' })
    expect(result.error?.issues[0]?.message).toBe('The end date cannot be before the start date.')
  })
  it('needs a web address for an event on the website', () => {
    const missing = eventSchema.safeParse({ ...valid, onWebsite: true })
    expect(missing.error?.issues[0]?.message).toBe('An event on the website needs a web address.')
    const bad = eventSchema.safeParse({ ...valid, onWebsite: true, publicSlug: 'Rad am Ring' })
    expect(bad.error?.issues[0]?.path).toEqual(['publicSlug'])
    expect(
      eventSchema.parse({ ...valid, onWebsite: true, publicSlug: 'rad-am-ring' }).publicSlug,
    ).toBe('rad-am-ring')
  })
})

describe('matchesView', () => {
  it('sorts events into the quick views', () => {
    const team = event({})
    const mandatory = event({ mandatory: true })
    const cancelled = event({ mandatory: true, status: 'cancelled' })
    const athlete = event({ teamEvent: false, proposedBy: 'i1' })
    const all = [team, mandatory, cancelled, athlete]
    expect(all.filter((e) => matchesView(e, 'all'))).toHaveLength(4)
    expect(all.filter((e) => matchesView(e, 'mandatory'))).toEqual([mandatory])
    expect(all.filter((e) => matchesView(e, 'team'))).toEqual([team, mandatory, cancelled])
    expect(all.filter((e) => matchesView(e, 'athlete'))).toEqual([athlete])
    expect(matchesView(team, 'going', true)).toBe(true)
    expect(matchesView(team, 'going', false)).toBe(false)
  })
})

describe('slugify', () => {
  it('makes a web address name from a title', () => {
    expect(slugify('Road Classics Ještěd')).toBe('road-classics-jested')
    expect(slugify('12. straat1 Jedermann-Radrennen Schwerin')).toBe(
      '12-straat1-jedermann-radrennen-schwerin',
    )
    expect(slugify('  Großer Preis!  ')).toBe('grosser-preis')
    expect(slugify('Tour de Mátra')).toBe('tour-de-matra')
  })
})

describe('instagramHandle', async () => {
  const { instagramHandle } = await import('@/data/profile-schema.ts')
  it('takes a handle, an @handle or a profile link', () => {
    expect(instagramHandle(' rider.one ')).toBe('rider.one')
    expect(instagramHandle('@rider_one')).toBe('rider_one')
    expect(instagramHandle('https://www.instagram.com/rider.one/?hl=de')).toBe('rider.one')
    expect(instagramHandle('instagram.com/rider.one')).toBe('rider.one')
  })
})
