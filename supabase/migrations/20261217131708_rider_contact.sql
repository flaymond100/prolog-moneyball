-- Rider profile basics (TODO 13.4, KB §5, §11, §12): what a rider edits
-- herself (location, Instagram handle, avatar) and the avatars bucket.
-- Location and Instagram are seen by the rider and staff; teammates see only
-- names and avatars, through event_roster(). Name and date of birth stay
-- coach-owned; the rider reads her own through my_rider_profile().

-- rider_contact ----------------------------------------------------------------

create table public.rider_contact (
  athlete_id text primary key references public.athletes (id) on delete cascade,
  location text check (char_length(location) <= 100),
  -- Handle only, without the @ (Instagram's own rules: letters, digits, . and _).
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  -- Object path in the avatars bucket, always inside the rider's own folder.
  avatar_path text check (avatar_path like athlete_id || '/%' and char_length(avatar_path) <= 200),
  updated_at timestamptz not null default now()
);

comment on table public.rider_contact is
  'What a rider edits herself: location, Instagram, avatar. Rider and staff read.';

create trigger rider_contact_set_updated_at
  before update on public.rider_contact
  for each row execute function public.set_updated_at();

alter table public.rider_contact enable row level security;
revoke all on public.rider_contact from anon;

create policy "Staff read rider contact"
  on public.rider_contact for select to authenticated
  using ((select public.is_staff()));

create policy "Riders read own contact"
  on public.rider_contact for select to authenticated
  using (athlete_id = (select public.current_athlete_id()));

create policy "Riders add own contact"
  on public.rider_contact for insert to authenticated
  with check (athlete_id = (select public.current_athlete_id()));

create policy "Riders update own contact"
  on public.rider_contact for update to authenticated
  using (athlete_id = (select public.current_athlete_id()))
  with check (athlete_id = (select public.current_athlete_id()));

-- The coach can clear an unsuitable avatar or handle.
create policy "Coach updates rider contact"
  on public.rider_contact for update to authenticated
  using ((select public.has_role('coach')))
  with check ((select public.has_role('coach')));

-- A rider's own profile -----------------------------------------------------------

create function public.my_rider_profile()
returns table (
  athlete_id text,
  name text,
  date_of_birth date,
  location text,
  instagram text,
  avatar_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, p.date_of_birth, c.location, c.instagram, c.avatar_path
    from public.athletes a
    left join public.rider_profiles p on p.athlete_id = a.id
    left join public.rider_contact c on c.athlete_id = a.id
   where a.id = (select public.current_athlete_id());
$$;

comment on function public.my_rider_profile() is
  'The signed-in rider''s name and date of birth (read only) with her contact details.';

revoke execute on function public.my_rider_profile() from public, anon;
grant execute on function public.my_rider_profile() to authenticated, service_role;

-- event_roster() gains the avatar ------------------------------------------------

drop function public.event_roster();

create function public.event_roster()
returns table (
  event_id uuid,
  athlete_id text,
  name text,
  avatar_path text,
  comment text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.event_id, e.athlete_id, a.name, c.avatar_path, e.comment, e.created_at, e.updated_at
    from public.event_entries e
    join public.athletes a on a.id = e.athlete_id
    left join public.rider_contact c on c.athlete_id = e.athlete_id
   where (select public.is_staff()) or (select public.is_rider())
   order by e.event_id, e.created_at, a.name;
$$;

comment on function public.event_roster() is
  'Every event entry with the rider''s name and avatar; staff and riders only.';

revoke execute on function public.event_roster() from public, anon;
grant execute on function public.event_roster() to authenticated, service_role;

-- avatars bucket -------------------------------------------------------------------
-- Private: the app shows avatars through short-lived signed URLs. The app
-- resizes to 512 px JPEG before upload; the bucket still refuses anything
-- over 2 MB or not an image.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Staff and riders read avatars"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and ((select public.is_staff()) or (select public.is_rider()))
  );

create policy "Riders upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.current_athlete_id())
  );

create policy "Riders replace own avatar"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.current_athlete_id())
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.current_athlete_id())
  );

create policy "Riders delete own avatar"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.current_athlete_id())
  );

create policy "Coach deletes avatars"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select public.has_role('coach')));
