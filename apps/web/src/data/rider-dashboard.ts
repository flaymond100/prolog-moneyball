import {
  EVENT_KIND_LABELS,
  isMandatory,
  isPast,
  openForRiders,
  type CalendarEvent,
} from '@/data/calendar.ts'
import { dateTile, seriesOf, shortMonthName } from '@/data/calendar-filters.ts'
import quotes from '@/data/quotes.json'

// The rider dashboard (TODO 13.12, KB §12): her next race, her season and the
// races she could still join. Pure logic on calendar dates, with today passed
// in (Leipzig's date), so every rule is unit tested.

const DAY = 86_400_000
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY

/** Whole calendar days from one ISO date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from))
}

/** "1 day", "125 days". */
export function dayCount(n: number): string {
  return `${String(n)} ${n === 1 ? 'day' : 'days'}`
}

function byStart(a: CalendarEvent, b: CalendarEvent) {
  return a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)
}

/** "25 Apr", "16–17 Jul", "28 Feb – 2 Mar". */
export function shortDate(start: string, end: string): string {
  const day = (iso: string) => String(Number(iso.slice(8, 10)))
  const month = (iso: string) => shortMonthName(Number(iso.slice(5, 7)))
  if (start === end) return `${day(start)} ${month(start)}`
  if (start.slice(0, 7) === end.slice(0, 7)) return `${day(start)}–${day(end)} ${month(end)}`
  return `${day(start)} ${month(start)} – ${day(end)} ${month(end)}`
}

/** "Sun 25 Apr", "Sat–Sun 8–9 May". */
export function weekdayDate(event: CalendarEvent): string {
  const { weekday } = dateTile(event.startDate, event.endDate)
  return `${weekday} ${shortDate(event.startDate, event.endDate)}`
}

/** "Bundesliga race", "Training camp". */
export function typeLabel(event: CalendarEvent): string {
  const label = EVENT_KIND_LABELS[event.kind]
  const series = seriesOf(event)
  return series
    ? `${series} ${label.toLowerCase()}`
    : label.charAt(0) + label.slice(1).toLowerCase()
}

export function placeOf(event: CalendarEvent): string {
  return [event.location, event.country].filter(Boolean).join(', ')
}

export interface Axis {
  start: string
  /** Last day shown. */
  end: string
  days: number
  /** The first day of each month on the axis; `at` is 0–1 along it. */
  months: { label: string; at: number }[]
  /** 0–1, or undefined when today is off the axis. */
  today?: number
}

export interface Dashboard {
  year: number
  nextRace?: CalendarEvent
  /** Days to the first day of her next race; 0 on any race day. */
  daysToRace: number
  /** This season's plan: races she is signed up for, team camps and meetings, by date. */
  plan: CalendarEvent[]
  races: CalendarEvent[]
  camps: CalendarEvent[]
  meetings: CalendarEvent[]
  nextEvent?: CalendarEvent
  /** From the last day of one race to the first day of the next. */
  gaps: { from: string; to: string; days: number }[]
  /** Races she can still sign up for, mandatory first, then by date. */
  openRaces: CalendarEvent[]
  axis: Axis
}

/** Every Monday on the axis, with its day of the month; drawn when zoomed in. */
export function weekTicks(axis: Pick<Axis, 'start' | 'days'>): { label: string; at: number }[] {
  const first = dayNumber(axis.start)
  // Day 0 (1 January 1970) was a Thursday, so Mondays are 4 more than a multiple of 7.
  const toMonday = (((4 - first) % 7) + 7) % 7
  const ticks = []
  for (let i = toMonday; i < axis.days; i += 7) {
    ticks.push({ label: String(new Date((first + i) * DAY).getUTCDate()), at: i / axis.days })
  }
  return ticks
}

function lastOfMonth(iso: string): string {
  const [y, m] = [Number(iso.slice(0, 4)), Number(iso.slice(5, 7))]
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

function buildAxis(year: number, plan: readonly CalendarEvent[], today: string): Axis {
  const eve = `${String(year - 1)}-12-18`
  const newYear = `${String(year)}-01-01`
  const start = today >= eve && today < newYear ? eve : newYear
  let end = `${String(year)}-10-31`
  for (const e of plan) if (e.endDate > end) end = lastOfMonth(e.endDate)
  const days = daysBetween(start, end) + 1
  const months: Axis['months'] = []
  for (let i = 0; ; i++) {
    const first = new Date(Date.UTC(year, i, 1)).toISOString().slice(0, 10)
    if (first > end) break
    months.push({
      label: shortMonthName(Number(first.slice(5, 7))),
      at: daysBetween(start, first) / days,
    })
  }
  const onAxis = today >= start && today <= end
  return { start, end, days, months, today: onAxis ? daysBetween(start, today) / days : undefined }
}

export function buildDashboard(
  events: readonly CalendarEvent[],
  signedUp: ReadonlySet<string>,
  today: string,
): Dashboard {
  const all = events
    .filter((e) => e.status === 'planned')
    .filter((e) =>
      e.kind === 'race'
        ? signedUp.has(e.id)
        : e.teamEvent && (e.kind === 'training_camp' || e.kind === 'meeting'),
    )
    .sort(byStart)
  const upcoming = all.filter((e) => !isPast(e, today))
  const nextRace = upcoming.find((e) => e.kind === 'race')

  // From 18 December the dashboard shows the coming season; otherwise the year of her next event.
  const thisYear = Number(today.slice(0, 4))
  const year =
    today.slice(5) >= '12-18'
      ? thisYear + 1
      : Math.max(thisYear, Number((upcoming[0]?.startDate ?? today).slice(0, 4)))
  const seasonStart =
    today >= `${String(year - 1)}-12-18` && today < `${String(year)}-01-01`
      ? `${String(year - 1)}-12-18`
      : `${String(year)}-01-01`
  const plan = all.filter(
    (e) => e.startDate >= seasonStart && e.startDate <= `${String(year)}-12-31`,
  )
  const races = plan.filter((e) => e.kind === 'race')

  return {
    year,
    nextRace,
    daysToRace: nextRace ? Math.max(0, daysBetween(today, nextRace.startDate)) : 0,
    plan,
    races,
    camps: plan.filter((e) => e.kind === 'training_camp'),
    meetings: plan.filter((e) => e.kind === 'meeting'),
    nextEvent: plan.find((e) => !isPast(e, today)),
    gaps: races.slice(1).flatMap((race, i) => {
      const from = races[i]?.endDate
      return from === undefined
        ? []
        : [{ from, to: race.startDate, days: Math.max(0, daysBetween(from, race.startDate)) }]
    }),
    openRaces: events
      .filter((e) => e.kind === 'race' && !signedUp.has(e.id) && openForRiders(e, today))
      .sort((a, b) => Number(isMandatory(b)) - Number(isMandatory(a)) || byStart(a, b)),
    axis: buildAxis(year, plan, today),
  }
}

/** "Hey, Anna", "Race week, Anna", "Good luck today, Anna"; without a name just "Hey". */
export function greeting(
  { nextRace, daysToRace }: Pick<Dashboard, 'nextRace' | 'daysToRace'>,
  name: string | undefined,
): string {
  const firstName = name?.trim().split(/\s+/)[0]
  const hello =
    !nextRace || daysToRace > 7 ? 'Hey' : daysToRace > 0 ? 'Race week' : 'Good luck today'
  return firstName ? `${hello}, ${firstName}` : hello
}

export interface Quote {
  text: string
  author: string
}

/** One quote a day from `quotes.json`, the same for every rider; starts over after the last. */
export function quoteOfTheDay(today: string): Quote | undefined {
  return quotes[dayNumber(today) % quotes.length]
}

// Wide timeline labels ---------------------------------------------------------------

/**
 * The lane of each label, in date order: the lowest where it overlaps none
 * before it, or −1 when all lanes are taken there.
 */
export function assignLanes(
  labels: readonly { center: number; width: number }[],
  lanes: number,
): number[] {
  const ends = Array.from({ length: lanes }, () => -Infinity)
  return labels.map(({ center, width }) => {
    const lane = ends.findIndex((end) => end <= center - width / 2)
    if (lane !== -1) ends[lane] = center + width / 2
    return lane
  })
}
