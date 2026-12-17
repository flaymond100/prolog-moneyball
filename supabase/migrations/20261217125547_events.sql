-- Team calendar (TODO 13.2, KB §5, §12): events (races, training camps,
-- meetings, other) with a description and logistics written by the coach,
-- and event_entries: who is going, each with the rider's own comment.
--
-- Staff and riders read everything here. The coach writes events and adds or
-- removes any rider at any time. A rider signs herself up, edits her comment
-- and withdraws only on a planned event that takes sign-ups, and only until
-- the day before it starts (Leipzig time).

-- enums ---------------------------------------------------------------------

create type public.event_kind as enum ('race', 'training_camp', 'meeting', 'other');
create type public.event_status as enum ('planned', 'cancelled');

-- events --------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  kind public.event_kind not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  start_date date not null,
  end_date date not null,
  location text check (char_length(location) <= 200),
  country text check (char_length(country) <= 100),
  -- UCI class or similar, e.g. "1.2" or "2.1"; races only.
  race_category text check (char_length(race_category) <= 50),
  website text check (website ~* '^https?://' and char_length(website) <= 500),
  status public.event_status not null default 'planned',
  description text check (char_length(description) <= 10000),
  -- Riders sign up only when this is on (the app turns it off for meetings).
  takes_sign_ups boolean not null default true,
  -- Logistics sections (KB §12), plain text with line breaks and links.
  hotel text check (char_length(hotel) <= 5000),
  travel text check (char_length(travel) <= 5000),
  schedule text check (char_length(schedule) <= 5000),
  other_info text check (char_length(other_info) <= 5000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint events_dates check (end_date >= start_date),
  constraint events_race_category_for_races check (race_category is null or kind = 'race')
);

comment on table public.events is
  'Team calendar: races, camps, meetings; coach writes, staff and riders read.';
comment on column public.events.travel is 'Logistics: arrival and departure.';

create index events_start_date_idx on public.events (start_date);

create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

alter table public.events enable row level security;
revoke all on public.events from anon;

create policy "Staff read events"
  on public.events for select to authenticated
  using ((select public.is_staff()));

create policy "Riders read events"
  on public.events for select to authenticated
  using ((select public.is_rider()));

create policy "Coach inserts events"
  on public.events for insert to authenticated
  with check ((select public.has_role('coach')));

create policy "Coach updates events"
  on public.events for update to authenticated
  using ((select public.has_role('coach')))
  with check ((select public.has_role('coach')));

create policy "Coach deletes events"
  on public.events for delete to authenticated
  using ((select public.has_role('coach')));

-- event_entries ---------------------------------------------------------------

create table public.event_entries (
  event_id uuid not null references public.events (id) on delete cascade,
  athlete_id text not null references public.athletes (id) on delete cascade,
  -- The rider's own note, e.g. "1 free seat in my car from Leipzig".
  comment text check (char_length(comment) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, athlete_id)
);

comment on table public.event_entries is
  'Who is going to an event, with the rider''s own comment.';

create index event_entries_athlete_idx on public.event_entries (athlete_id);

create trigger event_entries_set_updated_at
  before update on public.event_entries
  for each row execute function public.set_updated_at();

alter table public.event_entries enable row level security;
revoke all on public.event_entries from anon;
-- Only the comment changes after sign-up; moving an entry is a withdrawal
-- and a new sign-up.
revoke update on public.event_entries from authenticated;
grant update (comment) on public.event_entries to authenticated;

-- True while riders may sign up for, comment on or withdraw from the event:
-- planned, taking sign-ups, and before its start day in Leipzig.
create function public.event_open_for_riders(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events
     where id = p_event_id
       and status = 'planned'
       and takes_sign_ups
       and start_date > (now() at time zone 'Europe/Berlin')::date
  );
$$;

comment on function public.event_open_for_riders(uuid) is
  'True while riders may sign up, comment or withdraw: planned, taking sign-ups, before the start day.';

revoke execute on function public.event_open_for_riders(uuid) from public, anon;
grant execute on function public.event_open_for_riders(uuid) to authenticated, service_role;

create policy "Staff read event entries"
  on public.event_entries for select to authenticated
  using ((select public.is_staff()));

create policy "Riders read event entries"
  on public.event_entries for select to authenticated
  using ((select public.is_rider()));

create policy "Coach inserts event entries"
  on public.event_entries for insert to authenticated
  with check ((select public.has_role('coach')));

create policy "Coach updates event entries"
  on public.event_entries for update to authenticated
  using ((select public.has_role('coach')))
  with check ((select public.has_role('coach')));

create policy "Coach deletes event entries"
  on public.event_entries for delete to authenticated
  using ((select public.has_role('coach')));

create policy "Riders sign themselves up"
  on public.event_entries for insert to authenticated
  with check (
    athlete_id = (select public.current_athlete_id())
    and public.event_open_for_riders(event_id)
  );

create policy "Riders edit their own comment"
  on public.event_entries for update to authenticated
  using (
    athlete_id = (select public.current_athlete_id())
    and public.event_open_for_riders(event_id)
  )
  with check (
    athlete_id = (select public.current_athlete_id())
    and public.event_open_for_riders(event_id)
  );

create policy "Riders withdraw themselves"
  on public.event_entries for delete to authenticated
  using (
    athlete_id = (select public.current_athlete_id())
    and public.event_open_for_riders(event_id)
  );

-- Who is going, with names: riders cannot read athletes, so the names come
-- through this function, for staff and riders only.

create function public.event_roster()
returns table (
  event_id uuid,
  athlete_id text,
  name text,
  comment text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.event_id, e.athlete_id, a.name, e.comment, e.created_at, e.updated_at
    from public.event_entries e
    join public.athletes a on a.id = e.athlete_id
   where (select public.is_staff()) or (select public.is_rider())
   order by e.event_id, e.created_at, a.name;
$$;

comment on function public.event_roster() is
  'Every event entry with the rider''s name; staff and riders only.';

revoke execute on function public.event_roster() from public, anon;
grant execute on function public.event_roster() to authenticated, service_role;
