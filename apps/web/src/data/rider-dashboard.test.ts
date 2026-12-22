import { describe, expect, it } from 'vitest'
import type { CalendarEvent, EventKind } from '@/data/calendar.ts'
import quotes from '@/data/quotes.json'
import {
  assignLanes,
  buildDashboard,
  dayCount,
  greeting,
  quoteOfTheDay,
  shortDate,
  typeLabel,
  weekTicks,
} from '@/data/rider-dashboard.ts'

function event(
  title: string,
  kind: EventKind,
  start: string,
  end: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id: title,
    kind,
    title,
    startDate: `2027-${start}`,
    endDate: `2027-${end}`,
    location: null,
    country: null,
    raceCategory: null,
    website: null,
    status: 'planned',
    description: null,
    takesSignUps: kind !== 'meeting',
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
    updatedAt: '2026-12-21T10:00:00Z',
    ...extra,
  }
}

// The 2027 season from the task (Kosta, 22 December 2026).
const must = { mandatory: true }
const SEASON = [
  event('Season kick-off', 'meeting', '01-20', '01-20', must),
  event('Spring camp', 'training_camp', '03-13', '03-20', must),
  event('Race briefing', 'meeting', '04-22', '04-22'),
  event('Ittersdorf', 'race', '04-25', '04-25', { ...must, raceCategory: 'Bundesliga' }),
  event('Sudety Tour', 'race', '05-08', '05-09', { raceCategory: 'UCI Gran Fondo' }),
  event('Karbach', 'race', '05-30', '05-30', must),
  event('Summer camp', 'training_camp', '06-03', '06-06'),
  event('3RIDES', 'race', '06-20', '06-20'),
  event('Mid-season meeting', 'meeting', '06-30', '06-30'),
  event('Road Classics Vysočina', 'race', '07-16', '07-17', must),
  event('Rad am Ring', 'race', '07-24', '07-24'),
]
const SIGNED_UP = ['Ittersdorf', 'Karbach', 'Rad am Ring']

const at = (today: string, ...extra: string[]) =>
  buildDashboard(SEASON, new Set([...SIGNED_UP, ...extra]), today)
const gaps = (d: ReturnType<typeof at>) => d.gaps.map((g) => g.days)
const open = (d: ReturnType<typeof at>) => d.openRaces.map((e) => e.title)

describe('buildDashboard', () => {
  it('counts down to her next race and lists the open races, mandatory first', () => {
    const d = at('2026-12-21')
    expect(d.year).toBe(2027)
    expect(d.nextRace?.title).toBe('Ittersdorf')
    expect(d.daysToRace).toBe(125)
    expect(gaps(d)).toEqual([35, 55])
    expect(open(d)).toEqual(['Road Classics Vysočina', 'Sudety Tour', '3RIDES'])
    expect(d.nextEvent?.title).toBe('Season kick-off')
    expect([d.races.length, d.camps.length, d.meetings.length]).toEqual([3, 2, 3])
    expect(greeting(d, 'Anna Muster')).toBe('Hey, Anna')
  })

  it('updates the gaps and open races after a sign-up', () => {
    const one = at('2026-12-21', 'Road Classics Vysočina')
    expect(gaps(one)).toEqual([35, 47, 7])
    expect(open(one)).toHaveLength(2)
    const all = at('2026-12-21', 'Road Classics Vysočina', 'Sudety Tour', '3RIDES')
    expect(gaps(all)).toEqual([13, 21, 21, 26, 7])
    expect(open(all)).toEqual([])
  })

  it('moves on as the season passes', () => {
    const d = at('2027-06-14')
    expect(d.daysToRace).toBe(40)
    expect(open(d)).toEqual(['Road Classics Vysočina', '3RIDES'])
    const joined = at('2027-06-14', '3RIDES')
    expect(joined.daysToRace).toBe(6)
    expect(gaps(joined)).toEqual([35, 21, 34])
    expect(greeting(joined, 'Anna')).toBe('Race week, Anna')
  })

  it('stays on race day until the last day of the race', () => {
    const d = at('2027-07-17', 'Road Classics Vysočina')
    expect(d.nextRace?.title).toBe('Road Classics Vysočina')
    expect(d.daysToRace).toBe(0)
    expect(greeting(d, undefined)).toBe('Good luck today')
  })

  it('has no race left after the last one', () => {
    const d = at('2027-07-25')
    expect(d.nextRace).toBeUndefined()
    expect(greeting(d, ' ')).toBe('Hey')
  })

  it('leaves out cancelled events and camps or meetings a rider proposed', () => {
    const events = [
      event('Off', 'race', '05-01', '05-01', { status: 'cancelled' }),
      event('Coffee', 'meeting', '05-02', '05-02', { teamEvent: false }),
    ]
    expect(buildDashboard(events, new Set(['Off']), '2027-01-10').plan).toEqual([])
  })
})

describe('season axis', () => {
  it('starts on 18 December just before the season, else on 1 January', () => {
    expect(at('2026-12-21').axis).toMatchObject({ start: '2026-12-18', end: '2027-10-31' })
    expect(at('2026-12-01').axis).toMatchObject({ start: '2027-01-01', today: undefined })
    expect(at('2027-01-01').axis).toMatchObject({ start: '2027-01-01', today: 0 })
  })

  it('runs to the end of the month of a later event', () => {
    const late = event('Late camp', 'training_camp', '11-05', '11-08')
    expect(buildDashboard([late], new Set(), '2027-03-01').axis.end).toBe('2027-11-30')
  })

  it('marks every Monday', () => {
    const { axis } = at('2026-12-21')
    const ticks = weekTicks(axis)
    // 18 December 2026 is a Friday.
    expect(ticks.slice(0, 3).map((t) => t.label)).toEqual(['21', '28', '4'])
    expect(ticks[0]?.at).toBeCloseTo(3 / axis.days)
  })

  it('stacks labels that would overlap, and leaves out what no lane can hold', () => {
    const label = (center: number) => ({ center, width: 100 })
    expect(assignLanes([label(50), label(100), label(160), label(170)], 2)).toEqual([0, 1, 0, -1])
    expect(assignLanes([label(50), label(150)], 1)).toEqual([0, 0])
  })
})

describe('labels', () => {
  it('formats short dates, day counts and types', () => {
    expect(shortDate('2027-07-16', '2027-07-17')).toBe('16–17 Jul')
    expect(shortDate('2027-02-28', '2027-03-02')).toBe('28 Feb – 2 Mar')
    expect(dayCount(1)).toBe('1 day')
    expect(SEASON.slice(1, 4).map(typeLabel)).toEqual([
      'Training camp',
      'Meeting',
      'Bundesliga race',
    ])
  })
})

describe('quoteOfTheDay', () => {
  it('shows each of the 200 quotes once, then starts over', () => {
    const day = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)
    const cycle = Array.from({ length: 200 }, (_, i) => quoteOfTheDay(day(i))?.text)
    expect(quotes).toHaveLength(200)
    expect(new Set(cycle).size).toBe(200)
    expect(quoteOfTheDay(day(200))?.text).toBe(cycle[0])
    expect(quotes.every((q) => q.text !== '' && q.author !== '')).toBe(true)
  })
})
