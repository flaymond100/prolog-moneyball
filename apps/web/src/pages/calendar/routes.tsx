import { getRouteApi, Outlet } from '@tanstack/react-router'
import { useRole } from '@/data/role-store.ts'
import { CalendarPage } from '@/pages/calendar.tsx'
import { EventPage } from '@/pages/calendar/event.tsx'
import { EventDrawer } from '@/pages/calendar/event-drawer.tsx'
import { EventFormPage } from '@/pages/calendar/event-form.tsx'

// Staff calendar routes (TODO 13.3): the coach edits, other staff read. An
// event opens in a panel over the calendar (the calendar route's Outlet).

const eventRoute = getRouteApi('/app/calendar/$eventId')
const editRoute = getRouteApi('/app/calendar/$eventId/edit')

export function CalendarRoute() {
  return (
    <>
      <CalendarPage canEdit={useRole() === 'coach'} />
      <Outlet />
    </>
  )
}

export function EventRoute() {
  const { eventId } = eventRoute.useParams()
  return (
    <EventDrawer key={eventId} eventId={eventId} backTo="/calendar">
      <EventPage eventId={eventId} canEdit={useRole() === 'coach'} />
    </EventDrawer>
  )
}

export function NewEventRoute() {
  return <EventFormPage canEdit={useRole() === 'coach'} />
}

export function EditEventRoute() {
  const { eventId } = editRoute.useParams()
  return <EventFormPage eventId={eventId} canEdit={useRole() === 'coach'} />
}
