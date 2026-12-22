import { useAuth } from '@/auth/auth-context.ts'
import { EventList } from '@/pages/calendar.tsx'

// The rider's calendar (TODO 13.5): the team's events with Join on those she
// can sign up for, a Going filter, and the events riders propose (13.8).

export function RiderCalendarPage() {
  const { state } = useAuth()
  const athleteId = state.status === 'rider' ? state.athleteId : undefined
  return (
    <section aria-labelledby="page-title">
      <EventList
        eventHref={(id) => ({ to: '/me/calendar/$eventId', params: { eventId: id } })}
        ownAthleteId={athleteId}
        action={{ to: '/me/calendar/new', label: 'Propose Event' }}
      />
    </section>
  )
}
