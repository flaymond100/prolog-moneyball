import { useSyncExternalStore } from 'react'

// Three themes: light (default), dark, and glass: dark tokens with frosted,
// translucent panels over a backdrop with the PROLOG mark (index.css).
// index.html applies the saved theme before React mounts.

export type Theme = 'light' | 'dark' | 'glass'

const KEY = 'prolog.theme.v1'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function currentTheme(): Theme {
  const classes = document.documentElement.classList
  if (classes.contains('glass')) return 'glass'
  return classes.contains('dark') ? 'dark' : 'light'
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme)
}

/** Glass is a dark theme: `dark:` styles, charts and diagrams treat it as dark. */
export function useDarkTheme() {
  return useTheme() !== 'light'
}

export function setTheme(theme: Theme) {
  const classes = document.documentElement.classList
  classes.toggle('dark', theme !== 'light')
  classes.toggle('glass', theme === 'glass')
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Keep the new theme for this visit if storage is unavailable.
  }
  for (const listener of listeners) listener()
}

/** The Dark Mode button: light ↔ dark (from glass, back to light). */
export function toggleTheme() {
  setTheme(currentTheme() === 'light' ? 'dark' : 'light')
}

/** The Glass button: glass on, or back to light. */
export function toggleGlass() {
  setTheme(currentTheme() === 'glass' ? 'light' : 'glass')
}
