import { setPowerUnit, usePowerUnit, type PowerUnit } from '@/data/power-unit-store.ts'
import { cn } from '@/lib/utils.ts'

const OPTIONS: { unit: PowerUnit; label: string }[] = [
  { unit: 'wkg', label: 'W/kg' },
  { unit: 'w', label: 'W' },
]

/**
 * Switches power between W/kg and absolute watts. In W, power ratings rank
 * absolute watts within the squad (KB §6).
 */
export function PowerUnitToggle() {
  const current = usePowerUnit()
  return (
    <div
      role="group"
      aria-label="Power Unit"
      title="W/kg: ratings against the pro benchmarks. W: ratings rank absolute watts within the squad (1 lowest, 20 highest)."
      className="inline-flex rounded-lg bg-muted p-0.5 text-sm"
    >
      {OPTIONS.map(({ unit, label }) => (
        <button
          key={unit}
          type="button"
          aria-pressed={current === unit}
          onClick={() => {
            setPowerUnit(unit)
          }}
          className={cn(
            'rounded-md px-2.5 py-1 font-medium text-muted-foreground transition-colors hover:text-foreground',
            current === unit && 'bg-card text-foreground shadow-sm',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
