-- Athlete events and mandatory team events (TODO 13.8, KB §5, §12; agreed
-- with Kosta, 18 December 2026).
--
-- Riders propose their own events (any kind, all details) so the squad
-- organises itself in one calendar. An athlete event carries its own tag and
-- is never on the website or mandatory; the rider who proposed it edits and
-- deletes it, and so does the coach. The coach can make it a team event when
-- there is enough interest; only team events can be marked mandatory (shown
-- highlighted) or put on the website.

alter table public.events
  add column team_event boolean not null default true,
  -- The rider who proposed it; kept after it becomes a team event, for credit.
  add column proposed_by text references public.athletes (id) on delete set null,
  add column mandatory boolean not null default false,
  alter column created_by set default auth.uid(),
  add constraint events_mandatory_needs_team check (not mandatory or team_event),
  add constraint events_website_needs_team check (not on_website or team_event),
  add constraint events_athlete_event_not_public check (
    team_event
    or (public_slug is null and public_type is null and public_facts is null and public_note is null)
  );

comment on column public.events.team_event is
  'True for events the staff set; false for an athlete event a rider proposed.';
comment on column public.events.mandatory is
  'A team event every rider is expected at; highlighted in the calendar.';

-- Riders: their own athlete events ---------------------------------------------------

create policy "Riders propose athlete events"
  on public.events for insert to authenticated
  with check (
    (select public.is_rider()) and not team_event and proposed_by = (select public.current_athlete_id())
  );

create policy "Riders edit their own athlete events"
  on public.events for update to authenticated
  using (
    (select public.is_rider()) and not team_event and proposed_by = (select public.current_athlete_id())
  )
  with check (
    (select public.is_rider()) and not team_event and proposed_by = (select public.current_athlete_id())
  );

create policy "Riders delete their own athlete events"
  on public.events for delete to authenticated
  using (
    (select public.is_rider()) and not team_event and proposed_by = (select public.current_athlete_id())
  );

-- Who proposed what ------------------------------------------------------------------
-- Riders cannot read athletes, so the proposer's name comes through here.

create function public.event_proposers()
returns table (event_id uuid, athlete_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.proposed_by, a.name
    from public.events e
    join public.athletes a on a.id = e.proposed_by
   where (select public.is_staff()) or (select public.is_rider());
$$;

comment on function public.event_proposers() is
  'The rider who proposed each event, with her name; staff and riders only.';

revoke execute on function public.event_proposers() from public, anon;
grant execute on function public.event_proposers() to authenticated, service_role;
