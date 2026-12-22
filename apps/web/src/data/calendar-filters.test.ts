import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '@/data/calendar.ts'
import {
  buildCalendarView,
  clearFilters,
  dateTile,
  DEFAULT_FILTERS,
  eventCount,
  filtersFromSearch,
  hasActiveFilters,
  parseCalendarSearch,
  searchFromFilters,
  seriesOf,
  shortMonthName,
  type CalendarFilters,
} from '@/data/calendar-filters.ts'

const event = (id: string, over: Partial<CalendarEvent>): CalendarEvent => ({
  id,
  kind: 'race',
  title: id,
  startDate: '2027-03-10',
  endDate: over.startDate ?? '2027-03-10',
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

// The six team races of the task's fixture, all in 2027.
const FIXTURE: CalendarEvent[] = [
  event('Ittersdorf', { startDate: '2027-04-25', raceCategory: 'Bundesliga', mandatory: true }),
  event('Sudety Tour', {
    startDate: '2027-05-08',
    endDate: '2027-05-09',
    raceCategory: 'UCI Gran Fondo',
  }),
  event('Karbach', { startDate: '2027-05-30', raceCategory: 'Bundesliga', mandatory: true }),
  event('3RIDES', { startDate: '2027-06-20', raceCategory: 'UCI Gran Fondo' }),
  event('Road Classics Vysočina', {
    startDate: '2027-07-16',
    endDate: '2027-07-17',
    raceCategory: 'Jedermann',
    mandatory: true,
  }),
  event('Rad am Ring', { startDate: '2027-07-24', raceCategory: 'Jedermann' }),
]

const TODAY = '2027-01-01'
const f = (over: Partial<CalendarFilters>): CalendarFilters => ({ ...DEFAULT_FILTERS, ...over })
const view = (filters: CalendarFilters, events = FIXTURE, going?: Set<string>) =>
  buildCalendarView(events, filters, { today: TODAY, going })

/** Counts in the order Mandatory, Bundesliga, UCI Gran Fondo, Jedermann, Rider-organised. */
function counts(filters: CalendarFilters) {
  const c = view(filters).counts
  return [
    c.mandatory,
    c.series.Bundesliga,
    c.series['UCI Gran Fondo'],
    c.series.Jedermann,
    c.riderOrganised,
  ]
}
const titles = (filters: CalendarFilters) => view(filters).shown.map((e) => e.title)

describe('buildCalendarView: the fixture', () => {
  it.each<[string, Partial<CalendarFilters>, string[], number[]]>([
    ['none', {}, FIXTURE.map((e) => e.title), [3, 2, 2, 2, 0]],
    [
      'Mandatory',
      { mandatory: true },
      ['Ittersdorf', 'Karbach', 'Road Classics Vysočina'],
      [3, 2, 0, 1, 0],
    ],
    [
      'Mandatory + Jedermann',
      { mandatory: true, series: ['Jedermann'] },
      ['Road Classics Vysočina'],
      [1, 2, 0, 1, 0],
    ],
    [
      'Mandatory + Jedermann + Bundesliga',
      { mandatory: true, series: ['Jedermann', 'Bundesliga'] },
      ['Ittersdorf', 'Karbach', 'Road Classics Vysočina'],
      [3, 2, 0, 1, 0],
    ],
    [
      'the above + July',
      { mandatory: true, series: ['Jedermann', 'Bundesliga'], month: 7 },
      ['Road Classics Vysočina'],
      [1, 0, 0, 1, 0],
    ],
    ['Rider-organised', { riderOrganised: true }, [], [0, 0, 0, 0, 0]],
  ])('%s', (_, over, shown, expected) => {
    expect(titles(f(over))).toEqual(shown)
    expect(counts(f(over))).toEqual(expected)
  })

  it('derives the series from the events, in order of their first event', () => {
    expect(view(f({})).series).toEqual(['Bundesliga', 'UCI Gran Fondo', 'Jedermann'])
  })

  it('groups by month and puts dots in the strip, ignoring only the month filter', () => {
    const v = view(f({ mandatory: true, month: 7 }))
    expect(v.year).toBe(2027)
    expect(v.groups.map((g) => g.month)).toEqual([7])
    const dots = v.strip.map((m) => m.events.length)
    expect(dots).toEqual([0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0])
    expect(view(f({})).strip[4]?.events.map((e) => e.title)).toEqual(['Sudety Tour', 'Karbach'])
  })

  it('offers the kind menu only with more than one kind', () => {
    expect(view(f({})).kinds).toEqual(['race'])
    const camp = event('Camp', { kind: 'training_camp', startDate: '2027-02-01' })
    expect(view(f({}), [...FIXTURE, camp]).kinds).toEqual(['race', 'training_camp'])
    expect(titles(f({ kind: 'training_camp' }))).toEqual([])
  })
})

describe('buildCalendarView: edge cases', () => {
  it('counts an event without a series under no series filter, and shows it unfiltered', () => {
    const plain = event('Club Race', { startDate: '2027-08-01' })
    const v = view(f({}), [...FIXTURE, plain])
    expect(seriesOf(plain)).toBeNull()
    expect(v.series).toEqual(['Bundesliga', 'UCI Gran Fondo', 'Jedermann'])
    expect(v.shown.map((e) => e.title)).toContain('Club Race')
    expect(titles(f({ series: ['Bundesliga'] }))).not.toContain('Club Race')
    expect(seriesOf(event('x', { raceCategory: '  ' }))).toBeNull()
  })

  it('keeps every event of a busy month in the strip', () => {
    const busy = Array.from({ length: 6 }, (_, i) =>
      event(`June ${String(i)}`, { startDate: `2027-06-0${String(i + 1)}` }),
    )
    const june = view(f({}), busy).strip[5]
    expect(june?.events).toHaveLength(6)
  })

  it('files an event spanning two months under its start month', () => {
    const span = event('Spring Stage Race', { startDate: '2027-04-30', endDate: '2027-05-02' })
    const v = view(f({}), [span])
    expect(v.groups).toEqual([{ month: 4, events: [span] }])
    expect(v.strip[3]?.events).toEqual([span])
    expect(v.strip[4]?.events).toEqual([])
    expect(dateTile(span.startDate, span.endDate)).toEqual({ day: '30–2', weekday: 'Fri–Sun' })
  })

  it('shows one year at a time and steps between years with events', () => {
    const early = event('Winter Camp', { kind: 'training_camp', startDate: '2026-12-28' })
    const late = event('Opener 2029', { startDate: '2029-03-01' })
    const all = [early, ...FIXTURE, late]
    const today = '2026-12-01'

    // Upcoming opens on the busiest year, not on the first event's.
    const busiest = buildCalendarView(all, f({}), { today })
    expect(busiest.year).toBe(2027)
    expect(busiest.shown).toHaveLength(6)
    expect(busiest.prevYear).toBe(2026)
    expect(busiest.nextYear).toBe(2029)
    expect(busiest.multiYear).toBe(true)
    expect(busiest.tabTotal).toBe(8)

    const first = buildCalendarView(all, f({ year: 2026 }), { today })
    expect(first.shown.map((e) => e.title)).toEqual(['Winter Camp'])
    expect(first.prevYear).toBeUndefined()
    expect(first.nextYear).toBe(2027)
    // Counts and the strip cover the shown year only.
    expect(first.counts.mandatory).toBe(0)
    // 2028 has no events: the next year skips it.
    expect(buildCalendarView(all, f({ year: 2029 }), { today }).prevYear).toBe(2027)
  })

  it('opens Upcoming on the earlier year when two are equally busy', () => {
    const a = event('A', { startDate: '2027-11-01' })
    const b = event('B', { startDate: '2028-02-01' })
    expect(buildCalendarView([b, a], f({}), { today: TODAY }).year).toBe(2027)
  })

  it('shows past events most recent first and opens on their year', () => {
    const old = event('Autumn Classic', { startDate: '2026-10-04' })
    const older = event('Spring Opener', { startDate: '2026-03-01' })
    const v = buildCalendarView([older, old, ...FIXTURE], f({ when: 'past' }), {
      today: '2027-01-01',
    })
    expect(v.year).toBe(2026)
    expect(v.shown.map((e) => e.title)).toEqual(['Autumn Classic', 'Spring Opener'])
    expect(v.groups.map((g) => g.month)).toEqual([10, 3])
    expect(v.multiYear).toBe(false)
  })

  it('falls back to this year with no events in the tab', () => {
    const v = buildCalendarView([], f({}), { today: '2026-12-21' })
    expect(v.year).toBe(2026)
    expect(v.tabTotal).toBe(0)
    expect(v.strip.every((m) => m.events.length === 0)).toBe(true)
  })

  it('treats a cancelled mandatory event as not mandatory', () => {
    const off = event('Off', { mandatory: true, status: 'cancelled', startDate: '2027-02-01' })
    expect(view(f({ mandatory: true }), [off]).shown).toEqual([])
  })

  it('filters rider-organised events and, in the rider portal, her own sign-ups', () => {
    const gravel = event('Gravel Weekend', {
      kind: 'other',
      teamEvent: false,
      startDate: '2027-05-15',
    })
    const all = [...FIXTURE, gravel]
    const going = new Set(['Karbach', 'Gravel Weekend'])
    const rider = view(f({ riderOrganised: true }), all, going)
    expect(rider.shown).toEqual([gravel])
    expect(rider.counts.going).toBe(1)

    const mine = view(f({ going: true }), all, going)
    expect(mine.shown.map((e) => e.title)).toEqual(['Gravel Weekend', 'Karbach'])
    expect(mine.counts.riderOrganised).toBe(1)
    expect(mine.counts.mandatory).toBe(1)
  })

  it('keeps a chosen series that no event carries, so it can be turned off', () => {
    expect(view(f({ series: ['Gone'] })).series).toContain('Gone')
    expect(view(f({ series: ['Gone'] })).counts.series.Gone).toBe(0)
  })
})

describe('the URL query', () => {
  it('round-trips the filters and leaves defaults out', () => {
    const filters = f({
      when: 'past',
      year: 2027,
      month: 7,
      mandatory: true,
      series: ['Jedermann'],
      riderOrganised: true,
      going: true,
      kind: 'race',
    })
    const search = searchFromFilters(filters)
    expect(search).toEqual({
      when: 'past',
      year: 2027,
      month: 7,
      mandatory: true,
      series: ['Jedermann'],
      rider: true,
      going: true,
      kind: 'race',
    })
    expect(filtersFromSearch(parseCalendarSearch({ ...search }))).toEqual(filters)
    expect(searchFromFilters(DEFAULT_FILTERS)).toEqual({
      when: undefined,
      year: undefined,
      month: undefined,
      mandatory: undefined,
      series: undefined,
      rider: undefined,
      going: undefined,
      kind: undefined,
    })
  })

  it('reads strings and drops what it does not understand', () => {
    expect(
      parseCalendarSearch({
        when: 'later',
        year: '2027',
        month: '13',
        mandatory: 'true',
        series: 'Bundesliga',
        rider: '1',
        going: 'no',
        kind: 'party',
      }),
    ).toEqual({
      when: undefined,
      year: 2027,
      month: undefined,
      mandatory: true,
      series: ['Bundesliga'],
      rider: true,
      going: undefined,
      kind: undefined,
    })
    expect(parseCalendarSearch({ series: ['A', 'A', '', 3], year: 2.5 })).toMatchObject({
      series: ['A'],
      year: undefined,
    })
    expect(parseCalendarSearch({ series: [] }).series).toBeUndefined()
    expect(parseCalendarSearch({ series: 7 }).series).toBeUndefined()
  })

  it('knows when filters are active and clears all but Upcoming/Past', () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false)
    expect(hasActiveFilters(f({ year: 2028, when: 'past' }))).toBe(false)
    for (const over of [
      { mandatory: true },
      { series: ['A'] },
      { riderOrganised: true },
      { going: true },
      { kind: 'race' as const },
      { month: 3 },
    ]) {
      expect(hasActiveFilters(f(over))).toBe(true)
    }
    expect(clearFilters(f({ when: 'past', year: 2026, month: 3, mandatory: true }))).toEqual(
      f({ when: 'past' }),
    )
  })
})

describe('labels', () => {
  it('writes the date tile', () => {
    expect(dateTile('2027-04-25', '2027-04-25')).toEqual({ day: '25', weekday: 'Sun' })
    expect(dateTile('2027-05-08', '2027-05-09')).toEqual({ day: '8–9', weekday: 'Sat–Sun' })
  })

  it('counts events and names months', () => {
    expect(eventCount(1)).toBe('1 event')
    expect(eventCount(6)).toBe('6 events')
    expect(eventCount(0)).toBe('0 events')
    expect(shortMonthName(4)).toBe('Apr')
    expect(shortMonthName(13)).toBe('')
  })
})
