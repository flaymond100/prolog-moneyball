import { getRouteApi, Outlet } from '@tanstack/react-router'
import { useAuth } from '@/auth/auth-context.ts'
import { useMyProfile } from '@/data/rider-contact.ts'
import { EventDrawer } from '@/pages/calendar/event-drawer.tsx'
import { EventFormPage, type RiderAuthor } from '@/pages/calendar/event-form.tsx'
import { RiderCalendarPage } from '@/pages/me/calendar.tsx'
import { RiderEventPage } from '@/pages/me/event.tsx'

// Rider portal routes with params (TODO 13.5, 13.8).

const eventRoute = getRouteApi('/app/me/calendar/$eventId')
const editRoute = getRouteApi('/app/me/calendar/$eventId/edit')

export function RiderCalendarRoute() {
  return (
    <>
      <RiderCalendarPage />
      <Outlet />
    </>
  )
}

export function RiderEventRoute() {
  const { eventId } = eventRoute.useParams()
  return (
    <EventDrawer key={eventId} eventId={eventId} backTo="/me/calendar">
      <RiderEventPage eventId={eventId} />
    </EventDrawer>
  )
}

/** The signed-in rider, for her own athlete events. */
function useRiderAuthor(): RiderAuthor | undefined {
  const { state } = useAuth()
  const profile = useMyProfile()
  if (state.status !== 'rider') return undefined
  return { athleteId: state.athleteId, name: profile.data?.name ?? 'You' }
}

export function RiderNewEventRoute() {
  const rider = useRiderAuthor()
  return <EventFormPage canEdit={rider !== undefined} rider={rider} />
}

export function RiderEditEventRoute() {
  const { eventId } = editRoute.useParams()
  const rider = useRiderAuthor()
  return <EventFormPage eventId={eventId} canEdit={rider !== undefined} rider={rider} />
}
