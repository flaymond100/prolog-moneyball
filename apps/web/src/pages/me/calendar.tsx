import { useAuth } from '@/auth/auth-context.ts'
import { EventList } from '@/pages/calendar.tsx'

// The rider's calendar (TODO 13.5): the team's events, hers marked Going.

export function RiderCalendarPage() {
  const { state } = useAuth()
  const athleteId = state.status === 'rider' ? state.athleteId : undefined
  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <div>
        <h1 id="page-title" className="text-2xl font-semibold">
          Calendar
        </h1>
        <p className="text-sm text-muted-foreground">
          Races, camps and team events. Open one for the details and to sign up.
        </p>
      </div>
      <EventList
        eventHref={(id) => ({ to: '/me/calendar/$eventId', params: { eventId: id } })}
        ownAthleteId={athleteId}
      />
    </section>
  )
}
