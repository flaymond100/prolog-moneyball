-- Calendar emails (TODO 13.9, KB §5, §11, §12; agreed with Kosta, 21 December 2026).
--
-- A trigger on events queues every create, key-detail edit and delete of a
-- team event in event_changes. pg_cron calls the send-event-emails Edge
-- Function every five minutes, but only when an event's last change is at
-- least ten minutes old; the function merges that event's changes into one
-- email per person and sends them through Resend. Each login can switch the
-- emails off in notification_preferences; mandatory events reach everyone.

-- notification_preferences -----------------------------------------------------------

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  calendar_emails boolean not null default true,
  updated_at timestamptz not null default now()
);

comment on table public.notification_preferences is
  'Per login: whether calendar change emails are on. No row means on.';

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon, authenticated;
grant select on public.notification_preferences to authenticated;
grant insert (user_id, calendar_emails), update (calendar_emails)
  on public.notification_preferences to authenticated;

create policy "Staff and riders read own notification preferences"
  on public.notification_preferences for select to authenticated
  using (
    user_id = (select auth.uid()) and ((select public.is_staff()) or (select public.is_rider()))
  );

create policy "Staff and riders add own notification preferences"
  on public.notification_preferences for insert to authenticated
  with check (
    user_id = (select auth.uid()) and ((select public.is_staff()) or (select public.is_rider()))
  );

create policy "Staff and riders update own notification preferences"
  on public.notification_preferences for update to authenticated
  using (
    user_id = (select auth.uid()) and ((select public.is_staff()) or (select public.is_rider()))
  )
  with check (
    user_id = (select auth.uid()) and ((select public.is_staff()) or (select public.is_rider()))
  );

-- event_changes ---------------------------------------------------------------------

create type public.event_change_action as enum ('created', 'updated', 'deleted');

create table public.event_changes (
  id bigint generated always as identity primary key,
  -- No foreign key: a deleted event keeps its queued change.
  event_id uuid not null,
  action public.event_change_action not null,
  -- Key details (event_key_details) before and after; null before a create
  -- and after a delete.
  before jsonb,
  after jsonb,
  changed_by uuid default auth.uid() references auth.users (id) on delete set null,
  changed_at timestamptz not null default now(),
  -- Set by send-event-emails once the event's email went out, or when there
  -- was nothing to send; outcome says which.
  sent_at timestamptz,
  outcome text,

  constraint event_changes_shape check (
    (action = 'created' and before is null and after is not null)
    or (action = 'updated' and before is not null and after is not null)
    or (action = 'deleted' and before is not null and after is null)
  )
);

comment on table public.event_changes is
  'Calendar email queue: team event creates, key-detail edits and deletes.';

create index event_changes_unsent on public.event_changes (event_id, id) where sent_at is null;

alter table public.event_changes enable row level security;
revoke all on public.event_changes from anon, authenticated;
grant select on public.event_changes to authenticated;

create policy "Coach reads event changes"
  on public.event_changes for select to authenticated
  using ((select public.has_role('coach')));

-- The trigger -----------------------------------------------------------------------

-- The details whose change sends an email (KB §12). Website fields, the sign-up
-- switch and the race category are left out on purpose.
create function public.event_key_details(e public.events)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'title', e.title,
    'kind', e.kind,
    'start_date', e.start_date,
    'end_date', e.end_date,
    'location', e.location,
    'country', e.country,
    'status', e.status,
    'mandatory', e.mandatory,
    'description', e.description,
    'hotel', e.hotel,
    'travel', e.travel,
    'schedule', e.schedule,
    'other_info', e.other_info
  );
$$;

comment on function public.event_key_details(public.events) is
  'The event fields whose change sends a calendar email (KB §12).';

create function public.queue_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Events that ended before today (Leipzig) send no email.
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if tg_op = 'INSERT' then
    if new.team_event and new.end_date >= today then
      insert into public.event_changes (event_id, action, after)
      values (new.id, 'created', public.event_key_details(new));
    end if;
  elsif tg_op = 'DELETE' then
    if old.team_event and old.end_date >= today then
      insert into public.event_changes (event_id, action, before)
      values (old.id, 'deleted', public.event_key_details(old));
    end if;
  elsif new.team_event and not old.team_event then
    -- Make Team Event: new to everyone who was not following the athlete event.
    if new.end_date >= today then
      insert into public.event_changes (event_id, action, after)
      values (new.id, 'created', public.event_key_details(new));
    end if;
  elsif new.team_event
    and greatest(old.end_date, new.end_date) >= today
    and public.event_key_details(old) is distinct from public.event_key_details(new) then
    insert into public.event_changes (event_id, action, before, after)
    values (new.id, 'updated', public.event_key_details(old), public.event_key_details(new));
  end if;
  return null;
end;
$$;

comment on function public.queue_event_change() is
  'Queues a calendar email for each create, key-detail edit and delete of a team event.';

revoke execute on function public.queue_event_change() from public, anon, authenticated;

create trigger events_queue_change
  after insert or update or delete on public.events
  for each row execute function public.queue_event_change();

-- What the Edge Function reads ---------------------------------------------------------

-- Unsent changes of every event whose last change is at least ten minutes old,
-- so quick successive edits become one email.
create function public.event_changes_ready()
returns setof public.event_changes
language sql
stable
security definer
set search_path = ''
as $$
  select c.*
    from public.event_changes c
   where c.sent_at is null
     and c.event_id in (
       select event_id
         from public.event_changes
        where sent_at is null
        group by event_id
       having max(changed_at) <= now() - interval '10 minutes'
     )
   order by c.event_id, c.id;
$$;

comment on function public.event_changes_ready() is
  'Unsent calendar changes of events last changed at least 10 minutes ago; server only.';

revoke execute on function public.event_changes_ready() from public, anon, authenticated;
grant execute on function public.event_changes_ready() to service_role;

-- Everyone with a login, with their email switch (no row means on).
create function public.calendar_email_recipients()
returns table (user_id uuid, email text, is_rider boolean, calendar_emails boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.email::text, r.user_id is not null, coalesce(p.calendar_emails, true)
    from auth.users u
    left join public.staff s on s.user_id = u.id
    left join public.rider_accounts r on r.user_id = u.id
    left join public.notification_preferences p on p.user_id = u.id
   where (s.user_id is not null or r.user_id is not null)
     and coalesce(u.email, '') <> ''
   order by u.email;
$$;

comment on function public.calendar_email_recipients() is
  'Staff and rider logins with their email and calendar email switch; server only.';

revoke execute on function public.calendar_email_recipients() from public, anon, authenticated;
grant execute on function public.calendar_email_recipients() to service_role;

-- The job -------------------------------------------------------------------------

-- Every five minutes, and only when something is ready, so a quiet calendar
-- costs no function call. Secrets come from Vault when the job runs.
select cron.schedule(
  'send-event-emails',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/send-event-emails',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.event_changes_ready());
  $job$
);
