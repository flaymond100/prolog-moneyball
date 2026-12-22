import { cn } from '@/lib/utils.ts'

/** The calendar's date tile: the day over its weekday, amber for a mandatory event. */
export function DateTile({
  day,
  weekday,
  mandatory,
  compact = false,
}: {
  day: string
  weekday: string
  mandatory: boolean
  /** Smaller type, for a day with its month ("16 Jul"). */
  compact?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-[14px] leading-tight',
        mandatory
          ? 'bg-mandatory-tile text-mandatory-tile-foreground'
          : 'bg-secondary text-foreground',
      )}
    >
      <span
        className={cn(
          'font-semibold whitespace-nowrap tabular-nums',
          compact ? 'text-[13px]' : 'text-[18px] tracking-tight',
        )}
      >
        {day}
      </span>
      <span
        className={cn(
          'text-xs whitespace-nowrap',
          mandatory ? 'text-mandatory-tile-ink' : 'text-muted-foreground',
        )}
      >
        {weekday}
      </span>
    </span>
  )
}
