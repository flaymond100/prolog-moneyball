import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { supabase } from '@/lib/supabase.ts'

// Rider profile basics (TODO 13.4, KB §12): location, Instagram and avatar,
// which the rider edits herself, and her own name and date of birth, read
// only. Avatars live in the private `avatars` bucket and are shown through
// signed URLs. Without Supabase there are no avatars and an empty profile.

export interface RiderContact {
  location: string | null
  instagram: string | null
  avatarPath: string | null
}

export interface MyProfile extends RiderContact {
  athleteId: string
  name: string
  dateOfBirth: string | null
}

// Without Supabase (dev build, unit tests): the first mock rider's profile,
// kept in memory for the session.
function initialMockProfile(): MyProfile | null {
  const rider = MOCK_RIDERS[0]
  if (!rider) return null
  return {
    athleteId: rider.id,
    name: rider.name,
    dateOfBirth: rider.dateOfBirth ?? null,
    location: null,
    instagram: null,
    avatarPath: null,
  }
}

let mockProfile = initialMockProfile()

/** For tests: start again from the initial mock profile. */
export function resetMockProfile() {
  mockProfile = initialMockProfile()
}

const SIGNED_URL_SECONDS = 60 * 60

/** Signed URLs for avatar paths, refreshed before they expire. */
export function useAvatarUrls(paths: (string | null | undefined)[]) {
  const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))].sort()
  return useQuery({
    queryKey: ['avatars', wanted],
    enabled: supabase !== null && wanted.length > 0,
    staleTime: (SIGNED_URL_SECONDS - 10 * 60) * 1000,
    queryFn: async (): Promise<Record<string, string>> => {
      if (!supabase) return {}
      const { data, error } = await supabase.storage
        .from('avatars')
        .createSignedUrls(wanted, SIGNED_URL_SECONDS)
      if (error) throw new Error(`avatars: ${error.message}`)
      const urls: Record<string, string> = {}
      for (const item of data) {
        if (item.path && item.signedUrl) urls[item.path] = item.signedUrl
      }
      return urls
    },
  })
}

/** A rider's location, Instagram and avatar, for staff pages. */
export function useRiderContact(athleteId: string) {
  return useQuery({
    queryKey: ['rider-contact', athleteId],
    queryFn: async (): Promise<RiderContact | null> => {
      if (!supabase) return null
      const { data, error } = await supabase
        .from('rider_contact')
        .select('location, instagram, avatar_path')
        .eq('athlete_id', athleteId)
        .maybeSingle()
      if (error) throw new Error(`rider contact: ${error.message}`)
      return data
        ? { location: data.location, instagram: data.instagram, avatarPath: data.avatar_path }
        : null
    },
  })
}

/** The signed-in rider's own profile (rider portal). */
export function useMyProfile() {
  return useQuery({
    queryKey: ['my-profile'],
    queryFn: async (): Promise<MyProfile | null> => {
      if (!supabase) return mockProfile ? { ...mockProfile } : null
      const { data, error } = await supabase.rpc('my_rider_profile')
      if (error) throw new Error(`profile: ${error.message}`)
      const row = data[0]
      if (!row) return null
      return {
        athleteId: row.athlete_id,
        name: row.name,
        dateOfBirth: row.date_of_birth,
        location: row.location,
        instagram: row.instagram,
        avatarPath: row.avatar_path,
      }
    },
  })
}

async function saveMyContact({
  athleteId,
  contact,
}: {
  athleteId: string
  contact: RiderContact
}): Promise<void> {
  if (!supabase) {
    if (mockProfile?.athleteId === athleteId) mockProfile = { ...mockProfile, ...contact }
    return
  }
  const { error } = await supabase.from('rider_contact').upsert({
    athlete_id: athleteId,
    location: contact.location,
    instagram: contact.instagram,
    avatar_path: contact.avatarPath,
  })
  if (error) throw new Error(`Your profile could not be saved: ${error.message}`)
}

export function useSaveMyContact() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: saveMyContact,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['my-profile'] })
      await client.invalidateQueries({ queryKey: ['calendar'] })
    },
  })
}

// Avatar upload -----------------------------------------------------------------------

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
/** Larger photos are refused before resizing; the bucket itself allows 2 MB. */
export const AVATAR_MAX_INPUT_BYTES = 15 * 1024 * 1024
const AVATAR_SIZE = 512

/** Why a file cannot be an avatar, or null when it can. */
export function avatarFileProblem(file: { type: string; size: number }): string | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) {
    return 'Choose a JPEG, PNG or WebP photo.'
  }
  if (file.size > AVATAR_MAX_INPUT_BYTES) return 'Choose a photo under 15 MB.'
  return null
}

/** Crops the photo to a centred square and scales it to 512 px JPEG. */
async function squareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot resize photos.')
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  )
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('The photo could not be prepared.'))
      },
      'image/jpeg',
      0.85,
    )
  })
}

/**
 * Uploads a new avatar into the rider's folder under a fresh name (so no
 * cached copy shows), saves the path and deletes the previous file.
 */
async function uploadAvatar({
  athleteId,
  file,
  current,
}: {
  athleteId: string
  file: File
  current: RiderContact
}): Promise<void> {
  if (!supabase) throw new Error('Your profile needs the live database.')
  const problem = avatarFileProblem(file)
  if (problem) throw new Error(problem)
  const blob = await squareJpeg(file)
  const path = `${athleteId}/avatar-${String(Date.now())}.jpg`
  const upload = await supabase.storage
    .from('avatars')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (upload.error) throw new Error(`The photo could not be uploaded: ${upload.error.message}`)
  await saveMyContact({ athleteId, contact: { ...current, avatarPath: path } })
  if (current.avatarPath) await supabase.storage.from('avatars').remove([current.avatarPath])
}

async function removeAvatar({
  athleteId,
  current,
}: {
  athleteId: string
  current: RiderContact
}): Promise<void> {
  if (!supabase) throw new Error('Your profile needs the live database.')
  await saveMyContact({ athleteId, contact: { ...current, avatarPath: null } })
  if (current.avatarPath) await supabase.storage.from('avatars').remove([current.avatarPath])
}

function useProfileMutation<T>(fn: (arg: T) => Promise<void>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['my-profile'] })
      await client.invalidateQueries({ queryKey: ['calendar'] })
    },
  })
}

export const useUploadAvatar = () => useProfileMutation(uploadAvatar)
export const useRemoveAvatar = () => useProfileMutation(removeAvatar)
