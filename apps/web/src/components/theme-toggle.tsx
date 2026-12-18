import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { toggleTheme, useDarkTheme } from '@/data/theme-store.ts'

/** Light or dark glass; glass itself is always on. */
export function ThemeToggle() {
  const dark = useDarkTheme()
  const Icon = dark ? Sun : Moon

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Dark Mode"
      aria-pressed={dark}
      title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className="text-muted-foreground"
      onClick={toggleTheme}
    >
      <Icon aria-hidden="true" />
    </Button>
  )
}
