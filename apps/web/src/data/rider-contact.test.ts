import { describe, expect, it } from 'vitest'
import { avatarFileProblem } from '@/data/rider-contact.ts'
import { initials } from '@/lib/initials.ts'

describe('initials', () => {
  it('takes the first and last name', () => {
    expect(initials('Alma Kessler')).toBe('AK')
    expect(initials('  maria  de la  Cruz ')).toBe('MC')
    expect(initials('Cher')).toBe('C')
    expect(initials('')).toBe('')
  })
})

describe('avatarFileProblem', () => {
  it('accepts JPEG, PNG and WebP photos up to 15 MB', () => {
    expect(avatarFileProblem({ type: 'image/jpeg', size: 4_000_000 })).toBeNull()
    expect(avatarFileProblem({ type: 'image/png', size: 15 * 1024 * 1024 })).toBeNull()
    expect(avatarFileProblem({ type: 'image/webp', size: 1 })).toBeNull()
  })

  it('refuses other files and very large photos', () => {
    expect(avatarFileProblem({ type: 'image/heic', size: 1 })).toBe(
      'Choose a JPEG, PNG or WebP photo.',
    )
    expect(avatarFileProblem({ type: 'application/pdf', size: 1 })).toBe(
      'Choose a JPEG, PNG or WebP photo.',
    )
    expect(avatarFileProblem({ type: 'image/jpeg', size: 15 * 1024 * 1024 + 1 })).toBe(
      'Choose a photo under 15 MB.',
    )
  })
})
