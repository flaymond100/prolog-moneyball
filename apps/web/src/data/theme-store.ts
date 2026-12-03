import { useSyncExternalStore } from 'react'

const KEY = 'prolog.theme.v1'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// index.html applies the saved theme before React mounts.
function isDarkTheme() {
  return document.documentElement.classList.contains('dark')
}

export function useDarkTheme() {
  return useSyncExternalStore(subscribe, isDarkTheme)
}

export function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark')
  try {
    localStorage.setItem(KEY, dark ? 'dark' : 'light')
  } catch {
    // Keep the new theme for this visit if storage is unavailable.
  }
  for (const listener of listeners) listener()
}
