-- Calendar emails (TODO 13.9, KB §5, §12): the trigger queues team event
-- creates, key-detail edits and deletes; only the coach reads the queue; each
-- login keeps its own email switch; the server-only functions and the job.
begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history, public.events, public.event_changes cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
create extension if not exists pgtap with schema extensions;

select plan(41);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000005', 'outsider@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local'),
  ('00000000-0000-0000-0000-000000000007', 'rider.two@test.local');

insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');

insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two');

insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'),
  ('00000000-0000-0000-0000-000000000007', 'i2');

create function pg_temp.changes(p_event uuid)
returns text[]
language sql
as $$
  select coalesce(array_agg(action::text order by id), '{}') from public.event_changes where event_id = p_event;
$$;

-- The trigger ---------------------------------------------------------------------

insert into public.events (id, kind, title, start_date, end_date, location)
values ('20000000-0000-0000-0000-000000000001', 'race', 'Spring Classic', '2099-04-04', '2099-04-04', 'Leipzig');
select is(pg_temp.changes('20000000-0000-0000-0000-000000000001'), array['created'], 'a new team event is queued');
select is((select after ->> 'title' from public.event_changes where event_id = '20000000-0000-0000-0000-000000000001'),
  'Spring Classic', 'created: the key details are kept');

insert into public.events (id, kind, title, start_date, end_date, team_event, proposed_by)
values ('20000000-0000-0000-0000-000000000002', 'other', 'Coffee Ride', '2099-03-01', '2099-03-01', false, 'i1');
select is(pg_temp.changes('20000000-0000-0000-0000-000000000002'), '{}'::text[], 'an athlete event is not queued');

insert into public.events (id, kind, title, start_date, end_date)
values ('20000000-0000-0000-0000-000000000003', 'meeting', 'Old Meeting', '2000-01-01', '2000-01-01');
select is(pg_temp.changes('20000000-0000-0000-0000-000000000003'), '{}'::text[], 'an event that already ended is not queued');

update public.events set title = 'Spring Classic Leipzig', hotel = 'Hotel Fürstenhof'
 where id = '20000000-0000-0000-0000-000000000001';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000001'), array['created', 'updated'], 'a key-detail edit is queued');
select results_eq(
  $$select before ->> 'title', after ->> 'title', before ->> 'hotel', after ->> 'hotel'
      from public.event_changes where event_id = '20000000-0000-0000-0000-000000000001' and action = 'updated'$$,
  $$values ('Spring Classic', 'Spring Classic Leipzig', null::text, 'Hotel Fürstenhof')$$,
  'updated: before and after are kept');

update public.events set takes_sign_ups = false, race_category = '1.2', website = 'https://example.com'
 where id = '20000000-0000-0000-0000-000000000001';
select is(cardinality(pg_temp.changes('20000000-0000-0000-0000-000000000001')), 2,
  'the sign-up switch, race category and race website are not queued');

update public.events set on_website = true, public_slug = 'spring-classic', public_note = 'Our first race'
 where id = '20000000-0000-0000-0000-000000000001';
select is(cardinality(pg_temp.changes('20000000-0000-0000-0000-000000000001')), 2, 'website fields are not queued');

update public.events set status = 'cancelled' where id = '20000000-0000-0000-0000-000000000001';
select is((select after ->> 'status' from public.event_changes
            where event_id = '20000000-0000-0000-0000-000000000001' order by id desc limit 1),
  'cancelled', 'a cancellation is queued');

update public.events set mandatory = true where id = '20000000-0000-0000-0000-000000000001';
select is((select (after ->> 'mandatory')::boolean from public.event_changes
            where event_id = '20000000-0000-0000-0000-000000000001' order by id desc limit 1),
  true, 'marking it mandatory is queued');

update public.events set title = 'Coffee Ride Zwenkau' where id = '20000000-0000-0000-0000-000000000002';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000002'), '{}'::text[], 'editing an athlete event is not queued');

update public.events set team_event = true where id = '20000000-0000-0000-0000-000000000002';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000002'), array['created'],
  'making it a team event counts as created');

update public.events set title = 'Old Meeting (minutes)' where id = '20000000-0000-0000-0000-000000000003';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000003'), '{}'::text[], 'editing a past event is not queued');

update public.events set start_date = '2099-06-01', end_date = '2099-06-01'
 where id = '20000000-0000-0000-0000-000000000003';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000003'), array['updated'],
  'moving a past event into the future is queued');

delete from public.events where id = '20000000-0000-0000-0000-000000000003';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000003'), array['updated', 'deleted'], 'a delete is queued');
select is((select before ->> 'title' from public.event_changes
            where event_id = '20000000-0000-0000-0000-000000000003' and action = 'deleted'),
  'Old Meeting (minutes)', 'deleted: the last key details are kept');

insert into public.events (id, kind, title, start_date, end_date, team_event, proposed_by)
values ('20000000-0000-0000-0000-000000000004', 'other', 'Gravel Day', '2099-03-02', '2099-03-02', false, 'i2');
delete from public.events where id = '20000000-0000-0000-0000-000000000004';
select is(pg_temp.changes('20000000-0000-0000-0000-000000000004'), '{}'::text[], 'deleting an athlete event is not queued');

select throws_ok(
  $$insert into public.event_changes (event_id, action, before) values (gen_random_uuid(), 'created', '{}')$$,
  '23514', null, 'a created change has details after, not before');

-- Who made the change ---------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
update public.events set location = 'Markkleeberg' where id = '20000000-0000-0000-0000-000000000002';
select is((select changed_by from public.event_changes where event_id = '20000000-0000-0000-0000-000000000002'
            order by id desc limit 1),
  '00000000-0000-0000-0000-000000000001'::uuid, 'coach: the change records who made it');
select is((select count(*)::int from public.event_changes), 8, 'coach: reads the queue');
select throws_ok(
  $$insert into public.event_changes (event_id, action, after) values (gen_random_uuid(), 'created', '{}')$$,
  '42501', null, 'coach: cannot write the queue');
select throws_ok($$select * from public.event_changes_ready()$$, '42501', null,
  'coach: cannot run event_changes_ready');
select throws_ok($$select * from public.calendar_email_recipients()$$, '42501', null,
  'coach: cannot list email addresses');
reset role;

-- Ready after ten quiet minutes -----------------------------------------------------

select is_empty('select 1 from public.event_changes_ready()', 'nothing is ready while edits are recent');
update public.event_changes set changed_at = now() - interval '11 minutes'
 where event_id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003');
-- Event 2 has one old and one recent change.
update public.event_changes set changed_at = now() - interval '11 minutes'
 where event_id = '20000000-0000-0000-0000-000000000002' and action = 'created';
select results_eq(
  $$select event_id::text, count(*)::int from public.event_changes_ready() group by event_id order by event_id$$,
  $$values ('20000000-0000-0000-0000-000000000001', 4), ('20000000-0000-0000-0000-000000000003', 2)$$,
  'ready: every unsent change of events quiet for 10 minutes, none of an event still being edited');
update public.event_changes set sent_at = now(), outcome = 'sent to 3'
 where event_id = '20000000-0000-0000-0000-000000000003';
select results_eq(
  $$select distinct event_id::text from public.event_changes_ready()$$,
  $$values ('20000000-0000-0000-0000-000000000001')$$,
  'ready: sent changes are left out');

-- Recipients ----------------------------------------------------------------------

insert into public.notification_preferences (user_id, calendar_emails)
values ('00000000-0000-0000-0000-000000000007', false);
select results_eq(
  $$select email, is_rider, calendar_emails from public.calendar_email_recipients()$$,
  $$values ('coach@test.local', false, true), ('rider.one@test.local', true, true),
           ('rider.two@test.local', true, false), ('viewer@test.local', false, true)$$,
  'recipients: staff and riders with their switch, no one else');

-- Riders -------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;
select is_empty('select 1 from public.event_changes', 'rider: cannot read the queue');
select is_empty('select 1 from public.notification_preferences', 'rider: no switch row yet, and none of others');
select lives_ok(
  $$insert into public.notification_preferences (user_id, calendar_emails)
    values ('00000000-0000-0000-0000-000000000006', false)$$,
  'rider: switches her emails off');
select lives_ok(
  $$update public.notification_preferences set calendar_emails = true
     where user_id = '00000000-0000-0000-0000-000000000006'$$,
  'rider: switches them on again');
select results_eq('select user_id, calendar_emails from public.notification_preferences',
  $$values ('00000000-0000-0000-0000-000000000006'::uuid, true)$$, 'rider: reads only her own switch');
select throws_ok(
  $$insert into public.notification_preferences (user_id, calendar_emails)
    values ('00000000-0000-0000-0000-000000000001', false)$$,
  '42501', null, 'rider: cannot switch someone else''s emails off');
update public.notification_preferences set calendar_emails = true where user_id = '00000000-0000-0000-0000-000000000007';
select throws_ok(
  $$update public.notification_preferences set updated_at = now() - interval '1 day'$$,
  '42501', null, 'rider: changes only the switch');
reset role;
select is((select calendar_emails from public.notification_preferences where user_id = '00000000-0000-0000-0000-000000000007'),
  false, 'rider: a teammate''s switch is unchanged');

-- Staff, outsiders and anon ----------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select is_empty('select 1 from public.event_changes', 'viewer: cannot read the queue');
select lives_ok(
  $$insert into public.notification_preferences (user_id, calendar_emails)
    values ('00000000-0000-0000-0000-000000000004', false)$$,
  'viewer: switches their emails off');
reset role;

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.notification_preferences (user_id, calendar_emails)
    values ('00000000-0000-0000-0000-000000000005', false)$$,
  '42501', null, 'outsider: has no switch');
reset role;

select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok('select 1 from public.notification_preferences', '42501', null, 'anon: cannot read switches');
reset role;

-- The job ---------------------------------------------------------------------------

select results_eq(
  $$select schedule, active from cron.job where jobname = 'send-event-emails'$$,
  $$values ('*/5 * * * *'::text, true)$$,
  'send-event-emails is checked every five minutes');
select ok(
  (select command like '%/functions/v1/send-event-emails%'
      and command like '%vault.decrypted_secrets%cron_secret%'
      and command like '%where exists (select 1 from public.event_changes_ready())%'
     from cron.job where jobname = 'send-event-emails'),
  'the job calls the function with the Vault secret, only when changes are ready');

select * from finish();
rollback;
