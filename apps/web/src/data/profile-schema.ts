import { z } from 'zod'

// My Profile's rules (TODO 13.5): the limits match `rider_contact`. The
// Instagram field takes a handle, "@handle" or a profile link.

/** "@rider.one", "instagram.com/rider.one/" or "rider.one" → "rider.one". */
export function instagramHandle(input: string): string {
  const trimmed = input.trim()
  const link = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(trimmed)
  return (link?.[1] ?? trimmed).replace(/^@/, '')
}

export const profileSchema = z.object({
  location: z
    .string()
    .trim()
    .max(100, { error: 'Keep your location under 100 characters.' })
    .transform((v) => (v === '' ? null : v)),
  instagram: z
    .string()
    .transform(instagramHandle)
    .refine((v) => v === '' || /^[A-Za-z0-9._]{1,30}$/.test(v), {
      error: 'Use your Instagram handle: letters, numbers, dots and underscores, up to 30.',
    })
    .transform((v) => (v === '' ? null : v)),
})
