import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet.tsx'
import { useEvents } from '@/data/calendar.ts'
import { InEventDrawer } from '@/pages/calendar/event-drawer-context.ts'

// An event opens in a panel that slides in from the left over the calendar
// (requested by Kosta, 18 December 2026). It keeps its own URL, so a link to
// an event still works: it opens the calendar with the panel open. Closing it
// (×, Escape or a click beside it) goes back to the calendar where it was,
// with its tab, year and filters (the calendar's URL query).

/** Matches the panel's slide-out, so the calendar's URL changes once it has gone. */
const CLOSE_MS = 300

export function EventDrawer({
  eventId,
  backTo,
  children,
}: {
  eventId: string
  backTo: '/calendar' | '/me/calendar'
  children: ReactNode
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const title = useEvents().data?.find((e) => e.id === eventId)?.title ?? 'Event'

  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )

  function close(next: boolean) {
    if (next) return
    setOpen(false)
    timer.current = setTimeout(() => void navigate({ to: backTo, search: true }), CLOSE_MS)
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent
        side="left"
        aria-describedby={undefined}
        // Focus the panel itself, not the comment box: no keyboard popping up on a phone.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          if (e.target instanceof HTMLElement) e.target.focus()
        }}
        className="w-full gap-0 overflow-y-auto px-4 pt-12 pb-8 sm:max-w-2xl sm:px-6"
      >
        {/* Names the dialog; the page's own h1 stays the only heading. */}
        <SheetTitle asChild>
          <span className="sr-only">{title}</span>
        </SheetTitle>
        <InEventDrawer.Provider value={true}>{children}</InEventDrawer.Provider>
      </SheetContent>
    </Sheet>
  )
}
