import { z } from 'zod'

// My Profile's rules (TODO 13.5): the limits match `rider_contact`.

export const profileSchema = z.object({
  location: z
    .string()
    .trim()
    .max(100, { error: 'Keep your location under 100 characters.' })
    .transform((v) => (v === '' ? null : v)),
})
