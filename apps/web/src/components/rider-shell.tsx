import { Link, Navigate, Outlet, useLocation } from '@tanstack/react-router'
import { CalendarDays, LogOut, UserRound } from 'lucide-react'
import prologLogo from '@/assets/prolog-logo.svg'
import { useAuth } from '@/auth/auth-context.ts'
import { ThemeToggle } from '@/components/theme-toggle.tsx'
import { Button } from '@/components/ui/button.tsx'
import { cn } from '@/lib/utils.ts'

// The rider portal's frame (TODO 13.5, KB §12): phone first, two tabs. Any
// path outside /me, a staff link she was sent for instance, lands on her
// calendar; the staff views never render for a rider.

const TABS = [
  { to: '/me/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/me/profile', label: 'My Profile', icon: UserRound },
] as const

export function RiderShell() {
  const { signOut } = useAuth()
  const { pathname } = useLocation()

  if (pathname !== '/me' && !pathname.startsWith('/me/')) {
    return <Navigate to="/me/calendar" replace />
  }

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-4 px-4">
          <Link to="/me/calendar" className="shrink-0" title="Calendar">
            <img src={prologLogo} alt="PROLOG Audare Cycling Team" className="h-7 w-auto" />
          </Link>
          <nav aria-label="Rider" className="hidden flex-1 gap-1 sm:flex">
            {TABS.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                activeProps={{
                  className: 'bg-primary/10 text-primary',
                  'aria-current': 'page',
                }}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main aria-label="PROLOG Team Dashboard" className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>

      {/* Phones: the tabs sit at the bottom, within thumb reach. */}
      <nav
        aria-label="Rider tabs"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-2 border-t bg-background sm:hidden"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className={cn(
              'flex flex-col items-center gap-0.5 py-2 text-xs text-muted-foreground',
              '[&[aria-current=page]]:text-primary',
            )}
            activeProps={{ 'aria-current': 'page' }}
          >
            <tab.icon className="size-5" aria-hidden="true" />
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
