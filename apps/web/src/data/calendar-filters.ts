import { isMandatory, isPast, type CalendarEvent, type EventKind } from '@/data/calendar.ts'

// The Calendar's season strip and filters (variant C, 21 December 2026): pure
// logic, no React, so every rule is unit tested. Groups combine with AND
// (mandatory, series, rider-organised, going, kind, month); series combine
// with OR. A filter's count applies every other group but ignores its own.
// The list covers one year: the strip's.

export type When = 'upcoming' | 'past'

export const EVENT_KIND_VALUES: readonly EventKind[] = ['race', 'training_camp', 'meeting', 'other']

export interface CalendarFilters {
  when: When
  /** The strip's year; undefined is the default (see `defaultYear`). */
  year?: number
  /** 1–12; one month at a time. */
  month?: number
  mandatory: boolean
  /** Race categories, any of them (OR). */
  series: string[]
  riderOrganised: boolean
  /** Rider portal only: the events she is going to. */
  going: boolean
  kind?: EventKind
}

export const DEFAULT_FILTERS: CalendarFilters = {
  when: 'upcoming',
  mandatory: false,
  series: [],
  riderOrganised: false,
  going: false,
}

/** The URL query: only what differs from the defaults. */
export interface CalendarSearch {
  when?: 'past'
  year?: number
  month?: number
  mandatory?: true
  series?: string[]
  rider?: true
  going?: true
  kind?: EventKind
}

function int(value: unknown, min: number, max: number): number | undefined {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

function flag(value: unknown): true | undefined {
  return value === true || value === 'true' || value === 1 || value === '1' ? true : undefined
}

/** Reads the query leniently: anything unknown or malformed is dropped. */
export function parseCalendarSearch(search: Record<string, unknown>): CalendarSearch {
  const raw = search.series
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  const series = [
    ...new Set(list.filter((s): s is string => typeof s === 'string' && s.trim() !== '')),
  ]
  const kind = EVENT_KIND_VALUES.find((k) => k === search.kind)
  return {
    when: search.when === 'past' ? 'past' : undefined,
    year: int(search.year, 1900, 2999),
    month: int(search.month, 1, 12),
    mandatory: flag(search.mandatory),
    series: series.length > 0 ? series : undefined,
    rider: flag(search.rider),
    going: flag(search.going),
    kind,
  }
}

export function filtersFromSearch(search: CalendarSearch): CalendarFilters {
  return {
    when: search.when ?? 'upcoming',
    year: search.year,
    month: search.month,
    mandatory: search.mandatory ?? false,
    series: search.series ?? [],
    riderOrganised: search.rider ?? false,
    going: search.going ?? false,
    kind: search.kind,
  }
}

export function searchFromFilters(f: CalendarFilters): CalendarSearch {
  return {
    when: f.when === 'past' ? 'past' : undefined,
    year: f.year,
    month: f.month,
    mandatory: f.mandatory || undefined,
    series: f.series.length > 0 ? f.series : undefined,
    rider: f.riderOrganised || undefined,
    going: f.going || undefined,
    kind: f.kind,
  }
}

/** Whether any filter narrows the list (Upcoming/Past and the year are not filters). */
export function hasActiveFilters(f: CalendarFilters): boolean {
  return (
    f.mandatory ||
    f.series.length > 0 ||
    f.riderOrganised ||
    f.going ||
    f.kind !== undefined ||
    f.month !== undefined
  )
}

/** Clear: everything back to the defaults except Upcoming/Past. */
export function clearFilters(f: CalendarFilters): CalendarFilters {
  return { ...DEFAULT_FILTERS, when: f.when }
}

/** The race category is the event's series; empty means none. */
export function seriesOf(event: CalendarEvent): string | null {
  const s = event.raceCategory?.trim()
  return s === undefined || s === '' ? null : s
}

const yearOf = (iso: string) => Number(iso.slice(0, 4))
const monthOf = (iso: string) => Number(iso.slice(5, 7))

function byStart(a: CalendarEvent, b: CalendarEvent) {
  return a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)
}

type Group = 'mandatory' | 'series' | 'riderOrganised' | 'going' | 'kind' | 'month'

function matches(
  event: CalendarEvent,
  f: CalendarFilters,
  going: ReadonlySet<string>,
  skip?: Group,
): boolean {
  if (skip !== 'mandatory' && f.mandatory && !isMandatory(event)) return false
  if (skip !== 'series' && f.series.length > 0) {
    const s = seriesOf(event)
    if (s === null || !f.series.includes(s)) return false
  }
  if (skip !== 'riderOrganised' && f.riderOrganised && event.teamEvent) return false
  if (skip !== 'going' && f.going && !going.has(event.id)) return false
  if (skip !== 'kind' && f.kind !== undefined && event.kind !== f.kind) return false
  if (skip !== 'month' && f.month !== undefined && monthOf(event.startDate) !== f.month) {
    return false
  }
  return true
}

export interface StripMonth {
  /** 1–12. */
  month: number
  /** Events matching every filter but the month, in date order. */
  events: CalendarEvent[]
}

export interface MonthGroup {
  month: number
  events: CalendarEvent[]
}

export interface CalendarView {
  /** The strip's year, and the years before and after it that have events in this tab. */
  year: number
  prevYear?: number
  nextYear?: number
  /** Whether this tab has events in more than one year (shows the year buttons). */
  multiYear: boolean
  /** Series filters, in order of their first event. */
  series: string[]
  /** Kinds among the loaded events: the kind menu shows only with more than one. */
  kinds: EventKind[]
  counts: {
    mandatory: number
    series: Record<string, number>
    riderOrganised: number
    going: number
  }
  strip: StripMonth[]
  /** Events shown, sorted for the tab (upcoming ascending, past descending). */
  shown: CalendarEvent[]
  groups: MonthGroup[]
  /** Events in this tab across every year, before any filter. */
  tabTotal: number
}

/**
 * The year a tab opens on: Upcoming on the year with the most upcoming events
 * (the earlier on a tie), so late December does not open on a nearly empty
 * year (Kosta, 21 December 2026); Past on the most recent year.
 */
function defaultYear(
  tab: readonly CalendarEvent[],
  ordered: readonly CalendarEvent[],
  when: When,
  today: string,
): number {
  const first = ordered[0]
  if (!first) return yearOf(today)
  if (when === 'past') return yearOf(first.startDate)
  const counts = new Map<number, number>()
  for (const e of tab) counts.set(yearOf(e.startDate), (counts.get(yearOf(e.startDate)) ?? 0) + 1)
  let best = yearOf(first.startDate)
  for (const [y, n] of counts) {
    const top = counts.get(best) ?? 0
    if (n > top || (n === top && y < best)) best = y
  }
  return best
}

export function buildCalendarView(
  events: readonly CalendarEvent[],
  f: CalendarFilters,
  options: { today: string; going?: ReadonlySet<string> },
): CalendarView {
  const going = options.going ?? new Set<string>()
  const ascending = [...events].sort(byStart)
  const tab = ascending.filter((e) => (f.when === 'past') === isPast(e, options.today))
  const ordered = f.when === 'past' ? [...tab].reverse() : tab

  const years = [...new Set(tab.map((e) => yearOf(e.startDate)))].sort((a, b) => a - b)
  const year = f.year ?? defaultYear(tab, ordered, f.when, options.today)
  const prevYear = years.filter((y) => y < year).pop()
  const nextYear = years.find((y) => y > year)

  const inYear = ordered.filter((e) => yearOf(e.startDate) === year)

  // Series in order of their first event, plus any chosen ones no event carries now.
  const series = [
    ...new Set([...tab.map(seriesOf).filter((s): s is string => s !== null), ...f.series]),
  ]
  const kinds = EVENT_KIND_VALUES.filter((k) => events.some((e) => e.kind === k))

  const countIn = (group: Group, test: (e: CalendarEvent) => boolean) =>
    inYear.filter((e) => matches(e, f, going, group) && test(e)).length

  const counts = {
    mandatory: countIn('mandatory', isMandatory),
    series: Object.fromEntries(series.map((s) => [s, countIn('series', (e) => seriesOf(e) === s)])),
    riderOrganised: countIn('riderOrganised', (e) => !e.teamEvent),
    going: countIn('going', (e) => going.has(e.id)),
  }

  const stripEvents = tab.filter(
    (e) => yearOf(e.startDate) === year && matches(e, f, going, 'month'),
  )
  const strip = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    events: stripEvents.filter((e) => monthOf(e.startDate) === i + 1),
  }))

  const shown = inYear.filter((e) => matches(e, f, going))
  const groups: MonthGroup[] = []
  for (const e of shown) {
    const m = monthOf(e.startDate)
    const last = groups.at(-1)
    if (last?.month === m) last.events.push(e)
    else groups.push({ month: m, events: [e] })
  }

  return {
    year,
    prevYear,
    nextYear,
    multiYear: years.some((y) => y !== year),
    series,
    kinds,
    counts,
    strip,
    shown,
    groups,
    tabTotal: tab.length,
  }
}

// Labels ---------------------------------------------------------------------------

export const MONTH_NAMES = [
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
] as const

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? ''
}

export function shortMonthName(month: number): string {
  return monthName(month).slice(0, 3)
}

function weekday(iso: string): string {
  return WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] ?? ''
}

/** The date tile: "25" over "Sun", "8–9" over "Sat–Sun", "30–2" across two months. */
export function dateTile(start: string, end: string): { day: string; weekday: string } {
  const a = String(Number(start.slice(8, 10)))
  if (start === end) return { day: a, weekday: weekday(start) }
  const b = String(Number(end.slice(8, 10)))
  return { day: `${a}–${b}`, weekday: `${weekday(start)}–${weekday(end)}` }
}

/** "1 event", "6 events". */
export function eventCount(n: number): string {
  return `${String(n)} ${n === 1 ? 'event' : 'events'}`
}
