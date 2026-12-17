import { useAvatarUrls } from '@/data/rider-contact.ts'
import { initials } from '@/lib/initials.ts'
import { cn } from '@/lib/utils.ts'

// A rider's avatar (TODO 13.4), or her initials while there is none or the
// signed URL is loading.

const SIZES = { sm: 'size-8 text-xs', md: 'size-12 text-sm', lg: 'size-20 text-xl' } as const

export function Avatar({
  name,
  path,
  size = 'sm',
  className,
}: {
  name: string
  path: string | null | undefined
  size?: keyof typeof SIZES
  className?: string
}) {
  const { data: urls } = useAvatarUrls([path])
  const url = path ? urls?.[path] : undefined
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-medium text-primary',
        SIZES[size],
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  )
}
