import { Fragment, useState } from 'react'
import { isMandatory, isPast } from '@/data/calendar.ts'
import { dateTile } from '@/data/calendar-filters.ts'
import { dayCount, daysBetween, placeOf, shortDate, typeLabel } from '@/data/rider-dashboard.ts'
import {
  EventActions,
  Marker,
  SEASON_FOCUS,
  type SeasonProps,
} from '@/pages/me/dashboard/season-parts.tsx'
import { cn } from '@/lib/utils.ts'

// The season from top to bottom (compact layout): the next four events, or the
// whole season; tapping one opens it in place.

const SHORT = 4

export function SeasonList(props: SeasonProps) {
  const { dashboard, today, selected, onSelect } = props
  const [whole, setWhole] = useState(false)

  const next = dashboard.plan.filter((e) => !isPast(e, today)).slice(0, SHORT)
  const shown = whole ? dashboard.plan : next

  return (
    <section
      aria-label={`Season ${String(dashboard.year)}`}
      className="rounded-[22px] bg-season p-2 text-white"
    >
      {shown.length === 0 && <p className="p-4 text-sm text-season-muted">Your season is done.</p>}
      <ol>
        {shown.map((event, i) => {
          const before = shown[i - 1]
          const past = isPast(event, today)
          const open = event.id === selected?.id
          const gap = before ? Math.max(0, daysBetween(before.endDate, event.startDate)) : 0
          const isToday = before !== undefined && isPast(before, today) && !past
          const { weekday } = dateTile(event.startDate, event.endDate)
          return (
            <Fragment key={event.id}>
              {before && (
                <li
                  className="grid grid-cols-[84px_24px_minmax(0,1fr)] items-center gap-x-2 px-3 text-[13px] text-season-muted"
                  style={{ height: Math.min(80, 16 + 0.8 * gap) + 8 }}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'col-start-2 h-full justify-self-center border-l-2',
                      isToday ? 'border-white' : 'border-season-gap',
                    )}
                  />
                  <span className={cn(isToday && 'font-semibold text-white')}>
                    {isToday ? 'Today' : dayCount(gap)}
                  </span>
                </li>
              )}
              <li className={cn('rounded-2xl', open && 'bg-season-raised')}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => {
                    onSelect(event)
                  }}
                  className={cn(
                    'grid min-h-11 w-full grid-cols-[84px_24px_minmax(0,1fr)] gap-x-2 rounded-2xl px-3 py-2 text-left',
                    open ? 'bg-white text-season' : past && 'text-season-past',
                    SEASON_FOCUS,
                  )}
                >
                  <span className="text-sm font-semibold">
                    {shortDate(event.startDate, event.endDate)}
                    <span className="block text-xs font-normal opacity-80">{weekday}</span>
                  </span>
                  <span className="flex h-5 items-center justify-center">
                    <Marker event={event} selected={open} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{event.title}</span>
                    <span className="block text-[13px] opacity-80">
                      {isMandatory(event) && 'Mandatory · '}
                      {typeLabel(event)}
                    </span>
                    {open && placeOf(event) && (
                      <span className="block text-[13px]">{placeOf(event)}</span>
                    )}
                  </span>
                </button>
                {open && (
                  <div className="p-3">
                    <EventActions {...props} event={event} />
                  </div>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
      {dashboard.plan.length > next.length && (
        <button
          type="button"
          aria-expanded={whole}
          onClick={() => {
            setWhole(!whole)
          }}
          className={cn(
            'mt-3 h-12 w-full rounded-2xl bg-season-raised text-sm font-semibold hover:bg-season-button',
            SEASON_FOCUS,
          )}
        >
          {whole ? 'Show Less' : 'Show Whole Season'}
        </button>
      )}
    </section>
  )
}
