import { Link, Navigate, Outlet, useLocation } from '@tanstack/react-router'
import {
  CalendarDays,
  House,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Shirt,
  UserRound,
} from 'lucide-react'
import prologLogo from '@/assets/prolog-logo.svg'
import prologMark from '@/assets/prolog-mark.svg'
import { useAuth } from '@/auth/auth-context.ts'
import { Avatar } from '@/components/avatar.tsx'
import { ThemeToggle } from '@/components/theme-toggle.tsx'
import { Button } from '@/components/ui/button.tsx'
import { useMyProfile } from '@/data/rider-contact.ts'
import { useSidebarCollapsed } from '@/lib/sidebar-collapsed.ts'
import { cn } from '@/lib/utils.ts'

// The rider portal's frame (TODO 13.5, KB §12), laid out like the staff app:
// a collapsible menu on the left with her four views, a top bar with the theme toggle, her
// avatar and Sign Out, and the page at about 80% of the width. Phones get the
// tabs at the bottom instead, within thumb reach. Any path outside /me, a
// staff link she was sent for instance, lands on her dashboard; the staff
// views never render for a rider.

const TABS = [
  { to: '/me', label: 'Dashboard', icon: House },
  { to: '/me/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/me/kit', label: 'Kit', icon: Shirt },
  { to: '/me/profile', label: 'My Profile', icon: UserRound },
] as const

export function RiderShell() {
  const { signOut } = useAuth()
  const { pathname } = useLocation()
  const { data: profile } = useMyProfile()
  const [collapsed, toggle] = useSidebarCollapsed()

  if (pathname !== '/me' && !pathname.startsWith('/me/')) {
    return <Navigate to="/me" replace />
  }

  return (
    <div className="flex min-h-screen">
      <nav
        id="rider-nav"
        aria-label="Rider"
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 sm:flex',
          collapsed ? 'w-16' : 'w-56',
        )}
      >
        <div className={cn('flex items-center py-5', collapsed ? 'justify-center' : 'px-5')}>
          <Link
            to="/me"
            title="Dashboard"
            className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            {collapsed ? (
              <img src={prologMark} alt="PROLOG Audare Cycling Team" className="h-7 w-auto" />
            ) : (
              <img src={prologLogo} alt="PROLOG Audare Cycling Team" className="h-8 w-auto" />
            )}
          </Link>
        </div>
        <p
          className={cn(
            'px-5 pt-2 pb-2 text-[0.6875rem] font-medium tracking-wider text-muted-foreground uppercase',
            collapsed && 'sr-only',
          )}
        >
          Views
        </p>
        <ul className={cn('space-y-1', collapsed ? 'px-2' : 'px-3')}>
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: to === '/me' }}
                // Collapsed: icon only, the label stays for screen readers and as a tooltip.
                title={collapsed ? label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  collapsed ? 'justify-center px-0' : 'px-3',
                )}
                activeProps={{
                  className:
                    'bg-sidebar-primary text-sidebar-primary-foreground shadow-sm hover:bg-sidebar-primary hover:text-sidebar-primary-foreground',
                  'aria-current': 'page',
                }}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className={cn('whitespace-nowrap', collapsed && 'sr-only')}>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div
          className={cn('mt-auto border-t border-sidebar-border py-3', collapsed ? 'px-2' : 'px-3')}
        >
          <button
            type="button"
            onClick={toggle}
            aria-controls="rider-nav"
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand Menu' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              collapsed ? 'justify-center px-0' : 'px-3',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span className={cn('whitespace-nowrap', collapsed && 'sr-only')}>
              {collapsed ? 'Expand Menu' : 'Collapse Menu'}
            </span>
          </button>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col pb-20 sm:pb-0">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card/90 px-4 text-sm backdrop-blur sm:px-6">
          <Link to="/me" className="shrink-0 sm:hidden" title="Dashboard">
            <img src={prologMark} alt="PROLOG Audare Cycling Team" className="h-7 w-auto" />
          </Link>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            {profile && (
              <Link
                to="/me/profile"
                title="My Profile"
                className="rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Avatar name={profile.name} path={profile.avatarPath} />
                <span className="sr-only">My Profile ({profile.name})</span>
              </Link>
            )}
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sign Out</span>
            </Button>
          </div>
        </header>

        <main
          aria-label="PROLOG Team Dashboard"
          className={cn(
            'mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-7',
            // The dashboard's timeline needs the full width; it caps itself at 1120 px.
            pathname !== '/me' && 'xl:w-4/5 xl:px-0',
          )}
        >
          <Outlet />
        </main>
      </div>

      {/* Phones: the tabs sit at the bottom, within thumb reach. */}
      <nav
        aria-label="Rider tabs"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t bg-background sm:hidden"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            activeOptions={{ exact: tab.to === '/me' }}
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
