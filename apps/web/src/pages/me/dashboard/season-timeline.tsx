import { ChevronLeft, ChevronRight, Flag, Minus, Plus, Tent, Users } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { EVENT_KIND_LABELS, isMandatory, isPast, type CalendarEvent } from '@/data/calendar.ts'
import {
  dayCount,
  daysBetween,
  placeOf,
  shortDate,
  typeLabel,
  weekdayDate,
  weekTicks,
  type Dashboard,
} from '@/data/rider-dashboard.ts'
import { EventActions, SEASON_FOCUS, type SeasonProps } from '@/pages/me/dashboard/season-parts.tsx'
import {
  createSeasonScene,
  MAX_ZOOM,
  type SceneData,
  type SeasonScene,
} from '@/pages/me/dashboard/season-scene.ts'
import { cn } from '@/lib/utils.ts'

// The season as a road she rides along (wide layout): `season-scene.ts` draws
// it with three.js, this component owns the labels, the buttons and the card
// with the selected event. Loaded on demand, as three.js is only needed here.

const ICONS = { race: Flag, training_camp: Tent, meeting: Users, other: Users } as const

function sceneData(dashboard: Dashboard, today: string): SceneData {
  const { axis, plan, gaps } = dashboard
  const day = (iso: string) => daysBetween(axis.start, iso)
  return {
    days: axis.days,
    today: axis.today === undefined ? undefined : day(today) + 0.5,
    events: plan.map((e) => ({
      id: e.id,
      start: day(e.startDate),
      end: day(e.endDate) + 1,
      camp: e.kind === 'training_camp',
      mandatory: isMandatory(e),
      past: isPast(e, today),
    })),
    months: axis.months.map((m) => ({ key: m.label, day: m.at * axis.days })),
    weeks: weekTicks(axis).map((w) => w.at * axis.days),
    gaps: gaps.map((g) => ({ key: g.from + g.to, from: day(g.from) + 0.5, to: day(g.to) + 0.5 })),
  }
}

export default function SeasonTimeline(props: SeasonProps & { onUnsupported: () => void }) {
  const { dashboard, today, selected, onSelect, onUnsupported } = props
  const { plan, gaps, axis } = dashboard
  const headingId = useId()
  const stage = useRef<HTMLDivElement>(null)
  const scene = useRef<SeasonScene>()
  const [zoom, setZoom] = useState(1)

  const latest = useRef({ plan, onSelect, onUnsupported })
  useEffect(() => {
    latest.current = { plan, onSelect, onUnsupported }
  })

  useEffect(() => {
    if (!stage.current) return
    try {
      const created = createSeasonScene(stage.current, {
        onSelect: (id) => {
          const event = latest.current.plan.find((e) => e.id === id)
          if (event) latest.current.onSelect(event)
        },
        onZoom: setZoom,
      })
      scene.current = created
      return () => {
        created.dispose()
        scene.current = undefined
      }
    } catch {
      // No WebGL here: the page shows the season as a list instead.
      latest.current.onUnsupported()
    }
  }, [])

  useEffect(() => {
    scene.current?.setData(sceneData(dashboard, today))
  }, [dashboard, today])

  const selectedId = selected?.id
  useEffect(() => {
    scene.current?.select(selectedId)
    if (selectedId) scene.current?.reveal(selectedId)
  }, [selectedId, dashboard])

  const index = plan.findIndex((e) => e.id === selectedId)
  const [previous, next] = [plan[index - 1], plan[index + 1]]

  return (
    <section
      aria-labelledby={headingId}
      className="relative h-[540px] overflow-clip rounded-[22px] bg-[linear-gradient(180deg,#141127_0%,#2a2152_34%,#5b4590_58%,#1d1b2f_100%)] text-white shadow-card"
    >
      <div
        ref={stage}
        role="group"
        aria-label="Timeline"
        className="absolute inset-0 touch-pan-y overflow-clip select-none"
      >
        <ul>
          {plan.map((event) => (
            <EventLabel
              key={event.id}
              event={event}
              selected={event.id === selectedId}
              past={isPast(event, today)}
              onSelect={onSelect}
              onHover={(id) => {
                scene.current?.hover(id)
              }}
              onFocus={() => {
                scene.current?.reveal(event.id)
              }}
            />
          ))}
        </ul>
        <div aria-hidden="true" className="pointer-events-none">
          {axis.months.map((m) => (
            <span
              key={m.label}
              data-month={m.label}
              className="absolute top-0 left-0 text-[13px] font-medium text-season-muted transition-opacity"
            >
              {m.label}
            </span>
          ))}
          {axis.today !== undefined && (
            <span
              data-today=""
              className="absolute top-0 left-0 rounded-full bg-white px-2 text-xs leading-5 font-semibold text-season"
            >
              Today
            </span>
          )}
        </div>
        <ul aria-label="Days Between Races" className="pointer-events-none">
          {gaps.map((gap) => (
            <li
              key={gap.from + gap.to}
              data-gap={gap.from + gap.to}
              className="absolute top-0 left-0 flex items-center gap-1.5 text-xs whitespace-nowrap text-white/80 tabular-nums transition-opacity"
            >
              <Flag className="size-3 opacity-70" aria-hidden="true" />
              {dayCount(gap.days)}
              <Flag className="size-3 opacity-70" aria-hidden="true" />
            </li>
          ))}
        </ul>
      </div>

      <div className="pointer-events-none absolute inset-x-6 top-5 z-30 flex items-start justify-between gap-4">
        <div>
          <h2 id={headingId} className="text-xl font-semibold tracking-tight">
            Season {dashboard.year}
          </h2>
          <p className="mt-1 flex items-center gap-4 text-[13px] text-white/75">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-season-mandatory" aria-hidden="true" />
              Mandatory
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-season-optional" aria-hidden="true" />
              Optional
            </span>
          </p>
        </div>
        <div className="pointer-events-auto flex items-center rounded-full border border-white/15 bg-season/70 p-1 backdrop-blur">
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => scene.current?.reset()}
              className={cn(
                'h-9 rounded-full px-3 text-[13px] font-medium hover:bg-white/10',
                SEASON_FOCUS,
              )}
            >
              Whole Season
            </button>
          )}
          <RoundButton
            label="Zoom Out"
            disabled={zoom <= 1}
            onClick={() => scene.current?.zoomBy(1 / 1.7)}
          >
            <Minus className="size-4" aria-hidden="true" />
          </RoundButton>
          <RoundButton
            label="Zoom In"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => scene.current?.zoomBy(1.7)}
          >
            <Plus className="size-4" aria-hidden="true" />
          </RoundButton>
        </div>
      </div>

      <div className="absolute inset-x-4 bottom-4 z-30 flex items-center gap-2 rounded-[18px] border border-white/15 bg-season/75 p-2 shadow-[0_12px_40px_rgb(0_0_0/0.35)] backdrop-blur-xl">
        <RoundButton
          label="Previous Event"
          disabled={!previous}
          onClick={() => {
            if (previous) onSelect(previous)
          }}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </RoundButton>
        <div aria-live="polite" className="min-w-0 flex-1">
          {selected ? (
            // Keyed, so each newly selected event visibly arrives.
            <div
              key={selected.id}
              className="relative flex animate-in items-center justify-between gap-4 rounded-xl px-3 py-2 duration-300 fade-in slide-in-from-bottom-2 hover:bg-white/5 motion-reduce:animate-none"
            >
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{selected.title}</p>
                <p className="truncate text-sm text-season-muted">
                  {isMandatory(selected) && (
                    <span className="font-medium text-season-mandatory">Mandatory · </span>
                  )}
                  {[typeLabel(selected), weekdayDate(selected), placeOf(selected)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <EventActions {...props} event={selected} cover />
            </div>
          ) : (
            <p className="px-3 py-4 text-sm text-season-muted">Click an event on the road.</p>
          )}
        </div>
        <RoundButton
          label="Next Event"
          disabled={!next}
          onClick={() => {
            if (next) onSelect(next)
          }}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </RoundButton>
      </div>
    </section>
  )
}

function RoundButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30',
        SEASON_FOCUS,
      )}
    >
      {children}
    </button>
  )
}

/** The label on top of an event's pole; the scene moves it. */
function EventLabel({
  event,
  selected,
  past,
  onSelect,
  onHover,
  onFocus,
}: {
  event: CalendarEvent
  selected: boolean
  past: boolean
  onSelect: (event: CalendarEvent) => void
  onHover: (id: string | undefined) => void
  onFocus: () => void
}) {
  const Icon = ICONS[event.kind]
  const mandatory = isMandatory(event)
  return (
    <li data-event={event.id} className="group absolute top-0 left-0 transition-opacity">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => {
          onSelect(event)
        }}
        onPointerEnter={() => {
          onHover(event.id)
        }}
        onPointerLeave={() => {
          onHover(undefined)
        }}
        onFocus={(e) => {
          // From the keyboard only: a click must not move the road under the pointer first.
          if (e.currentTarget.matches(':focus-visible')) onFocus()
        }}
        className={cn(
          'flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1 text-left whitespace-nowrap transition-colors',
          selected
            ? 'border-white bg-white text-season shadow-[0_6px_24px_rgb(255_255_255/0.25)]'
            : 'border-white/15 bg-season/80 group-data-hover:border-white/50 group-data-hover:bg-season-button',
          past && !selected && 'text-season-muted',
          SEASON_FOCUS,
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0',
            mandatory
              ? selected
                ? 'text-mandatory-tile-ink'
                : 'text-season-mandatory'
              : selected
                ? 'text-season-optional-selected'
                : 'text-season-optional',
          )}
        />
        <span>
          <span className="block max-w-[180px] truncate text-[13px] leading-[18px] font-semibold">
            {event.title}
          </span>
          <span className="block text-[11px] leading-[14px] opacity-80">
            {shortDate(event.startDate, event.endDate)}
          </span>
        </span>
        <span className="sr-only">
          {mandatory ? ', mandatory ' : ', '}
          {EVENT_KIND_LABELS[event.kind].toLowerCase()}
        </span>
      </button>
    </li>
  )
}
