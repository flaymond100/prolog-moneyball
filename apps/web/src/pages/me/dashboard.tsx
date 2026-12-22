import { Link } from '@tanstack/react-router'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/auth/auth-context.ts'
import { Button } from '@/components/ui/button.tsx'
import {
  leipzigToday,
  useAddEntry,
  useEventRoster,
  useEvents,
  useRemoveEntry,
  type CalendarEvent,
} from '@/data/calendar.ts'
import {
  buildDashboard,
  dayCount,
  greeting,
  placeOf,
  quoteOfTheDay,
  weekdayDate,
  type Dashboard,
} from '@/data/rider-dashboard.ts'
import { useMyProfile } from '@/data/rider-contact.ts'
import { cn } from '@/lib/utils.ts'
import { useWidth } from '@/lib/use-width.ts'
import { OtherRaces } from '@/pages/me/dashboard/other-races.tsx'
import { SeasonList } from '@/pages/me/dashboard/season-list.tsx'
import { EmptySeason } from '@/pages/me/dashboard/season-parts.tsx'

// The rider's start page (TODO 13.12, KB §12): days to her next race, her
// season on one timeline and the races she could still join. It reads the same
// events and sign-ups as her Calendar; the rules live in `data/rider-dashboard.ts`.

const WIDE = 960

// three.js comes with it, so it loads only on a wide screen.
const SeasonTimeline = lazy(() => import('@/pages/me/dashboard/season-timeline.tsx'))

export function RiderDashboardPage() {
  const { state } = useAuth()
  const athleteId = state.status === 'rider' ? state.athleteId : undefined
  const events = useEvents()
  const roster = useEventRoster()
  const today = leipzigToday()
  const dashboard = useMemo(() => {
    if (!events.data || !roster.data) return undefined
    const mine = roster.data.filter((r) => r.athleteId === athleteId).map((r) => r.eventId)
    return buildDashboard(events.data, new Set(mine), today)
  }, [events.data, roster.data, athleteId, today])
  const error = events.error ?? roster.error

  return (
    <section aria-labelledby="page-title" className="mx-auto max-w-[1120px]">
      {dashboard && athleteId ? (
        <DashboardView dashboard={dashboard} athleteId={athleteId} today={today} />
      ) : (
        <div className="space-y-4">
          <h1 id="page-title" className="text-[25px] font-semibold">
            Dashboard
          </h1>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              Your season could not be loaded: {error.message}
            </p>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Loading your season…
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function DashboardView({
  dashboard,
  athleteId,
  today,
}: {
  dashboard: Dashboard
  athleteId: string
  today: string
}) {
  const { data: profile } = useMyProfile()
  const add = useAddEntry()
  const remove = useRemoveEntry()
  const [selectedId, setSelectedId] = useState<string>()
  const [message, setMessage] = useState('')
  const [webgl, setWebgl] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const width = useWidth(ref)
  const wide = width >= WIDE

  const quote = quoteOfTheDay(today)
  const selected = dashboard.plan.find((e) => e.id === selectedId) ?? dashboard.nextEvent
  const pending = add.isPending || remove.isPending
  const error = add.error ?? remove.error

  function signUp(event: CalendarEvent) {
    setMessage('')
    remove.reset()
    add.mutate(
      { eventId: event.id, athleteId, name: profile?.name ?? '' },
      {
        onSuccess: () => {
          setSelectedId(event.id)
          setMessage(`You're signed up for ${event.title}. Your coach can see it.`)
        },
      },
    )
  }

  function withdraw(event: CalendarEvent) {
    if (!window.confirm(`Withdraw from ${event.title}?`)) return
    setMessage('')
    add.reset()
    remove.mutate(
      { eventId: event.id, athleteId },
      {
        onSuccess: () => {
          setMessage(`You've withdrawn from ${event.title}.`)
        },
      },
    )
  }

  const season = {
    dashboard,
    today,
    selected,
    onSelect: (event: CalendarEvent) => {
      setSelectedId(event.id)
    },
    onWithdraw: withdraw,
    pending,
  }

  return (
    <div ref={ref} className="space-y-4">
      <header className="flex items-center justify-between gap-6 pb-2">
        <div className="min-w-0">
          <h1
            id="page-title"
            className={wide ? 'text-[30px] font-semibold' : 'text-[25px] font-semibold'}
          >
            {greeting(dashboard, profile?.name)}
          </h1>
        </div>
        {wide && (
          <Button variant="outline" size="lg" asChild>
            <Link to="/me/calendar">Team Calendar</Link>
          </Button>
        )}
      </header>

      <div role="status">
        {message && <p className="rounded-xl bg-secondary px-5 py-3 text-sm">{message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}

      <div className={wide ? 'grid grid-cols-2 gap-4' : 'space-y-4'}>
        <Countdown dashboard={dashboard} wide={wide} />
        {quote && (
          <figure className="flex flex-col justify-center rounded-[22px] bg-secondary p-6">
            <blockquote
              className={cn(
                'font-semibold',
                // Long quotes in smaller type, so the card stays about as tall as the countdown.
                !wide || quote.text.length > 90 ? 'text-lg leading-snug' : 'text-[24px]',
                quote.text.length > 130 && 'text-base leading-snug',
              )}
            >
              “{quote.text}”
            </blockquote>
            <figcaption className="mt-1.5 text-sm text-muted-foreground">{quote.author}</figcaption>
          </figure>
        )}
      </div>

      {dashboard.plan.length === 0 ? (
        <EmptySeason />
      ) : wide && webgl ? (
        <Suspense
          fallback={
            <div role="status" className="h-[540px] rounded-[22px] bg-season p-6 text-season-muted">
              Loading your season…
            </div>
          }
        >
          <SeasonTimeline
            {...season}
            onUnsupported={() => {
              setWebgl(false)
            }}
          />
        </Suspense>
      ) : (
        <SeasonList {...season} />
      )}

      <OtherRaces races={dashboard.openRaces} onSignUp={signUp} pending={pending} />

      {!wide && (
        <Button variant="outline" className="h-12 w-full" asChild>
          <Link to="/me/calendar">Team Calendar</Link>
        </Button>
      )}
    </div>
  )
}

function Countdown({ dashboard, wide }: { dashboard: Dashboard; wide: boolean }) {
  const { nextRace: race, daysToRace } = dashboard
  return (
    <section
      aria-label="Next Race"
      className="flex flex-col justify-center rounded-[22px] border bg-card p-6 shadow-card"
    >
      {race ? (
        <>
          <p className={wide ? 'flex flex-wrap items-baseline gap-x-2' : undefined}>
            <span
              className={
                wide
                  ? 'text-[40px] leading-tight font-semibold tracking-tight'
                  : 'block text-[34px] leading-tight font-semibold tracking-tight'
              }
            >
              {daysToRace === 0 ? 'Today' : dayCount(daysToRace)}
            </span>{' '}
            <span className={wide ? 'text-xl font-semibold' : 'block text-lg font-semibold'}>
              {daysToRace === 0 ? race.title : `to ${race.title}`}
            </span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {[weekdayDate(race), placeOf(race)].filter(Boolean).join(', ')}
          </p>
        </>
      ) : (
        <p className="text-xl font-semibold">No more races on your plan.</p>
      )}
    </section>
  )
}
