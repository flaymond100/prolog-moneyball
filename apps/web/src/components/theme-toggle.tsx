import { Moon, Sparkles, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button.tsx'
import { toggleGlass, toggleTheme, useTheme } from '@/data/theme-store.ts'

/** Dark Mode and Glass buttons for the top bars: two independent choices. */
export function ThemeToggle() {
  const { mode, glass } = useTheme()
  const dark = mode === 'dark'
  const Icon = dark ? Sun : Moon

  return (
    <>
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
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Glass Theme"
        aria-pressed={glass}
        title={glass ? 'Turn Glass Off (Solid Panels)' : 'Turn Glass On'}
        className="text-muted-foreground"
        onClick={toggleGlass}
      >
        <Sparkles aria-hidden="true" />
      </Button>
    </>
  )
}
