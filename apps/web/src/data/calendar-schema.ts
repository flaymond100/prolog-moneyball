import { z } from 'zod'

// The event form's rules (TODO 13.3): the limits match the `events` table,
// messages in British English.

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} can be at most ${String(max)} characters.` })
    .transform((v) => (v === '' ? null : v))

export const eventSchema = z
  .object({
    kind: z.enum(['race', 'training_camp', 'meeting', 'other'], { error: 'Choose a kind.' }),
    title: z
      .string()
      .trim()
      .min(1, { error: 'Give the event a title.' })
      .max(200, { error: 'The title can be at most 200 characters.' }),
    startDate: z.string().min(1, { error: 'Choose the start date.' }),
    endDate: z.string().min(1, { error: 'Choose the end date.' }),
    location: optionalText('The location', 200),
    country: optionalText('The country', 100),
    raceCategory: optionalText('The race category', 50),
    website: optionalText('The website', 500).refine((v) => v === null || /^https?:\/\//i.test(v), {
      error: 'The website must start with https:// or http://.',
    }),
    status: z.enum(['planned', 'cancelled']),
    description: optionalText('The description', 10000),
    takesSignUps: z.boolean(),
    hotel: optionalText('Hotel', 5000),
    travel: optionalText('Arrival and departure', 5000),
    schedule: optionalText('Schedule', 5000),
    otherInfo: optionalText('Other information', 5000),
  })
  .refine((v) => v.endDate >= v.startDate, {
    error: 'The end date cannot be before the start date.',
    path: ['endDate'],
  })
