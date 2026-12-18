-- The public race calendar on the team website (TODO 13.7, KB §11–12,
-- agreed with Kosta, 18 December 2026). The coach ticks "Show on website" per
-- event and writes its public text here. Anyone may read those events through
-- website_races(), which returns only public fields: never the description,
-- logistics or who is going.

alter table public.events
  add column on_website boolean not null default false,
  -- The race's address on the website, e.g. /races?race=rad-am-ring.
  add column public_slug text
    check (public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(public_slug) <= 80),
  -- What kind of race, as the website shows it, e.g. "Criterium".
  add column public_type text check (char_length(public_type) <= 60),
  -- Distance and climbing, e.g. "100 km, 1,700 m up".
  add column public_facts text check (char_length(public_facts) <= 200),
  -- The short story under the race on the website.
  add column public_note text check (char_length(public_note) <= 1000),
  add constraint events_on_website_needs_slug check (not on_website or public_slug is not null);

create unique index events_public_slug_key on public.events (public_slug);

comment on column public.events.on_website is
  'Shown on the public team website through website_races() (KB §11).';

-- Public read --------------------------------------------------------------------
-- Security definer: anon has no access to events itself. The column list is
-- the whole of what the public sees.

create function public.website_races()
returns table (
  slug text,
  title text,
  kind public.event_kind,
  start_date date,
  end_date date,
  location text,
  country text,
  race_category text,
  type text,
  facts text,
  note text,
  website text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.public_slug, e.title, e.kind, e.start_date, e.end_date, e.location, e.country,
         e.race_category, e.public_type, e.public_facts, e.public_note, e.website
    from public.events e
   where e.on_website
     and e.status = 'planned'
   order by e.start_date, e.title;
$$;

comment on function public.website_races() is
  'The public race calendar for the team website: ticked, planned events, public fields only.';

revoke execute on function public.website_races() from public;
grant execute on function public.website_races() to anon, authenticated, service_role;
