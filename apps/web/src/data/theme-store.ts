import { useSyncExternalStore } from 'react'

// Two independent choices from the top bar: light or dark, and glass on or
// off. Glass (frosted, translucent panels over a backdrop with the PROLOG
// mark, index.css) is on by default, in dark (agreed with Kosta, 18 December
// 2026). index.html applies the saved theme before React mounts.

export type Mode = 'light' | 'dark'
export interface Theme {
  mode: Mode
  glass: boolean
}

/** v2: Glass became the default, so earlier saved choices start again from it. */
const KEY = 'prolog.theme.v2'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** A string snapshot, so React compares it by value: "dark-glass", "light", … */
function snapshot(): string {
  const classes = document.documentElement.classList
  const mode = classes.contains('dark') ? 'dark' : 'light'
  return classes.contains('glass') ? `${mode}-glass` : mode
}

export function useTheme(): Theme {
  const value = useSyncExternalStore(subscribe, snapshot)
  return { mode: value.startsWith('dark') ? 'dark' : 'light', glass: value.endsWith('-glass') }
}

/** Dark styles, charts and diagrams follow the mode; glass on or off does not matter to them. */
export function useDarkTheme() {
  return useTheme().mode === 'dark'
}

function apply(theme: Theme) {
  const classes = document.documentElement.classList
  classes.toggle('dark', theme.mode === 'dark')
  classes.toggle('glass', theme.glass)
  try {
    localStorage.setItem(KEY, theme.glass ? `${theme.mode}-glass` : theme.mode)
  } catch {
    // Keep the new theme for this visit if storage is unavailable.
  }
  for (const listener of listeners) listener()
}

function current(): Theme {
  const classes = document.documentElement.classList
  return { mode: classes.contains('dark') ? 'dark' : 'light', glass: classes.contains('glass') }
}

/** The Dark Mode button: light ↔ dark, keeping glass as it is. */
export function toggleTheme() {
  const theme = current()
  apply({ ...theme, mode: theme.mode === 'dark' ? 'light' : 'dark' })
}

/** The Glass button: frosted panels on or off, keeping light or dark. */
export function toggleGlass() {
  const theme = current()
  apply({ ...theme, glass: !theme.glass })
}
