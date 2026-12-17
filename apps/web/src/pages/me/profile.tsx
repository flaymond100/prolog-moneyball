import { useRef, useState, type FormEvent } from 'react'
import { Avatar } from '@/components/avatar.tsx'
import { Button } from '@/components/ui/button.tsx'
import { profileSchema } from '@/data/profile-schema.ts'
import {
  avatarFileProblem,
  useMyProfile,
  useRemoveAvatar,
  useSaveMyContact,
  useUploadAvatar,
  type MyProfile,
} from '@/data/rider-contact.ts'
import { formatDate } from '@/lib/format.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// My Profile in the rider portal (TODO 13.5, KB §12): her photo, location and
// Instagram, which she edits; her name and date of birth, which the coach
// owns.

const control =
  'h-10 w-full rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive'

export function MyProfilePage() {
  const profile = useMyProfile()
  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <h1 id="page-title" className="text-2xl font-semibold">
        My Profile
      </h1>
      {profile.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your profile…
        </p>
      )}
      {profile.error && (
        <p role="alert" className="text-sm text-destructive">
          Your profile could not be loaded: {profile.error.message}
        </p>
      )}
      {profile.data === null && (
        <p className="text-sm text-muted-foreground">
          Your profile could not be found. Ask the coach to check your account.
        </p>
      )}
      {profile.data && (
        <>
          <PhotoPanel profile={profile.data} />
          <DetailsPanel key={profile.data.athleteId} profile={profile.data} />
        </>
      )}
    </section>
  )
}

function PhotoPanel({ profile }: { profile: MyProfile }) {
  const upload = useUploadAvatar()
  const remove = useRemoveAvatar()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const busy = upload.isPending || remove.isPending
  const error = problem ?? upload.error?.message ?? remove.error?.message

  function choose(file: File | undefined) {
    if (!file) return
    const why = avatarFileProblem(file)
    setProblem(why)
    if (why) return
    upload.mutate({ athleteId: profile.athleteId, file, current: profile })
  }

  return (
    <Panel title="Photo">
      <div className="flex items-center gap-4">
        <Avatar name={profile.name} path={profile.avatarPath} size="lg" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Choose a photo"
            onChange={(e) => {
              choose(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button type="button" disabled={busy} onClick={() => input.current?.click()}>
            {upload.isPending ? 'Uploading…' : profile.avatarPath ? 'Change Photo' : 'Add Photo'}
          </Button>
          {profile.avatarPath && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setProblem(null)
                remove.mutate({ athleteId: profile.athleteId, current: profile })
              }}
            >
              Remove Photo
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Your teammates and staff see your photo on events. It is cropped to a square.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Panel>
  )
}

function DetailsPanel({ profile }: { profile: MyProfile }) {
  const save = useSaveMyContact()
  const [location, setLocation] = useState(profile.location ?? '')
  const [instagram, setInstagram] = useState(profile.instagram ?? '')
  const [errors, setErrors] = useState<{ location?: string; instagram?: string }>({})
  const [saved, setSaved] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    setSaved(false)
    const parsed = profileSchema.safeParse({ location, instagram })
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if ((key === 'location' || key === 'instagram') && !next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    setInstagram(parsed.data.instagram ?? '')
    save.mutate(
      {
        athleteId: profile.athleteId,
        contact: { ...parsed.data, avatarPath: profile.avatarPath },
      },
      {
        onSuccess: () => {
          setSaved(true)
        },
      },
    )
  }

  return (
    <Panel title="Details">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Name</dt>
          <dd>{profile.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Date of Birth</dt>
          <dd>{profile.dateOfBirth ? formatDate(profile.dateOfBirth) : 'Not entered'}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        To correct your name or date of birth, ask the coach.
      </p>

      <form onSubmit={submit} noValidate className="space-y-3 pt-2" aria-label="Your details">
        <div className="space-y-1">
          <label htmlFor="profile-location" className="text-xs text-muted-foreground">
            Location
          </label>
          <input
            id="profile-location"
            value={location}
            placeholder="e.g. Leipzig"
            aria-invalid={errors.location ? true : undefined}
            aria-describedby={errors.location ? 'profile-location-error' : undefined}
            onChange={(e) => {
              setSaved(false)
              setLocation(e.target.value)
            }}
            className={control}
          />
          {errors.location && (
            <p id="profile-location-error" className="text-xs text-destructive">
              {errors.location}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <label htmlFor="profile-instagram" className="text-xs text-muted-foreground">
            Instagram
          </label>
          <div className="flex items-center gap-1">
            <span className="text-sm text-muted-foreground" aria-hidden="true">
              @
            </span>
            <input
              id="profile-instagram"
              value={instagram}
              placeholder="your.handle"
              autoCapitalize="none"
              autoCorrect="off"
              aria-invalid={errors.instagram ? true : undefined}
              aria-describedby={errors.instagram ? 'profile-instagram-error' : undefined}
              onChange={(e) => {
                setSaved(false)
                setInstagram(e.target.value)
              }}
              className={control}
            />
          </div>
          {errors.instagram && (
            <p id="profile-instagram-error" className="text-xs text-destructive">
              {errors.instagram}
            </p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Staff see your location and Instagram; teammates do not.
        </p>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save Details'}
          </Button>
          {saved && (
            <span role="status" className="text-sm text-muted-foreground">
              Saved.
            </span>
          )}
          {save.error && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}
        </div>
      </form>
    </Panel>
  )
}
