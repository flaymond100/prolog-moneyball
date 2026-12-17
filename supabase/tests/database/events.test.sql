-- Team calendar (TODO 13.2, KB §5): events and event_entries. The coach
-- writes everything; a rider signs herself up, comments and withdraws only on
-- a planned event that takes sign-ups, before its start day.
begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history, public.events cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com');
create extension if not exists pgtap with schema extensions;

select plan(47);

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

insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two'), ('i3', 'Rider Three');

insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'),
  ('00000000-0000-0000-0000-000000000007', 'i2');

-- Leipzig's today, as the policies see it.
create temporary table today as select (now() at time zone 'Europe/Berlin')::date as d;
grant select on today to authenticated;

insert into public.events (id, kind, title, start_date, end_date, race_category, takes_sign_ups, status, hotel)
select v.id::uuid, v.kind::public.event_kind, v.title, t.d + v.starts, t.d + v.starts + v.days,
       v.category, v.sign_ups, v.status::public.event_status, v.hotel
  from today t, (values
    ('10000000-0000-0000-0000-000000000001', 'race', 'Open Race', 10, 0, '1.2', true, 'planned', 'Hotel Am Markt'),
    ('10000000-0000-0000-0000-000000000002', 'meeting', 'Team Meeting', 5, 0, null, false, 'planned', null),
    ('10000000-0000-0000-0000-000000000003', 'race', 'Race Today', 0, 1, null, true, 'planned', null),
    ('10000000-0000-0000-0000-000000000004', 'training_camp', 'Past Camp', -20, 7, null, true, 'planned', null),
    ('10000000-0000-0000-0000-000000000005', 'race', 'Cancelled Race', 10, 0, null, true, 'cancelled', null),
    ('10000000-0000-0000-0000-000000000006', 'race', 'Tomorrow Race', 1, 0, null, true, 'planned', null)
  ) as v (id, kind, title, starts, days, category, sign_ups, status, hotel);

insert into public.event_entries (event_id, athlete_id, comment) values
  ('10000000-0000-0000-0000-000000000001', 'i2', 'Driving from Halle'),
  ('10000000-0000-0000-0000-000000000003', 'i1', null),
  ('10000000-0000-0000-0000-000000000004', 'i1', null);

-- Schema --------------------------------------------------------------------------

select col_is_pk('public', 'event_entries', array['event_id', 'athlete_id'], 'one entry per rider per event');
select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date) values ('race', 'Backwards', '2027-03-02', '2027-03-01')$$,
  '23514', null, 'an event cannot end before it starts');
select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date, race_category) values ('meeting', 'M', '2027-03-01', '2027-03-01', '1.2')$$,
  '23514', null, 'only races have a race category');
select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date, website) values ('race', 'R', '2027-03-01', '2027-03-01', 'javascript:alert(1)')$$,
  '23514', null, 'a website must be an http(s) link');
select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date) values ('race', '   ', '2027-03-01', '2027-03-01')$$,
  '23514', null, 'an event needs a title');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id, comment) values ('10000000-0000-0000-0000-000000000001', 'i3', repeat('x', 301))$$,
  '23514', null, 'a comment is at most 300 characters');

select ok(public.event_open_for_riders('10000000-0000-0000-0000-000000000001'), 'open: planned, sign-ups on, starts later');
select ok(public.event_open_for_riders('10000000-0000-0000-0000-000000000006'), 'open: starts tomorrow');
select ok(not public.event_open_for_riders('10000000-0000-0000-0000-000000000002'), 'closed: takes no sign-ups');
select ok(not public.event_open_for_riders('10000000-0000-0000-0000-000000000003'), 'closed: starts today');
select ok(not public.event_open_for_riders('10000000-0000-0000-0000-000000000004'), 'closed: in the past');
select ok(not public.event_open_for_riders('10000000-0000-0000-0000-000000000005'), 'closed: cancelled');

-- Rider One (i1) ----------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.events), 6, 'rider: reads every event');
select is((select hotel from public.events where title = 'Open Race'), 'Hotel Am Markt', 'rider: reads logistics');
select results_eq(
  $$select name, comment from public.event_roster() where event_id = '10000000-0000-0000-0000-000000000001'$$,
  $$values ('Rider Two', 'Driving from Halle')$$,
  'rider: sees who is going, with names and comments');
select throws_ok($$select * from public.athletes$$, '42501', null, 'rider: still no athletes table');

select lives_ok(
  $$insert into public.event_entries (event_id, athlete_id, comment) values ('10000000-0000-0000-0000-000000000001', 'i1', '1 free seat in my car')$$,
  'rider: signs herself up for an open event');
select lives_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000006', 'i1')$$,
  'rider: signs up for an event that starts tomorrow');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000001', 'i3')$$,
  '42501', null, 'rider: cannot sign up a teammate');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000002', 'i1')$$,
  '42501', null, 'rider: cannot sign up where sign-ups are off');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000004', 'i3')$$,
  '42501', null, 'rider: cannot sign up after the start date');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000005', 'i1')$$,
  '42501', null, 'rider: cannot sign up for a cancelled event');

update public.event_entries set comment = 'Train from Leipzig'
 where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i1';
update public.event_entries set comment = 'hacked'
 where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i2';
update public.event_entries set comment = 'too late'
 where event_id = '10000000-0000-0000-0000-000000000003' and athlete_id = 'i1';
select throws_ok(
  $$update public.event_entries set athlete_id = 'i3' where athlete_id = 'i1'$$,
  '42501', null, 'rider: cannot move an entry to another rider');
select throws_ok(
  $$update public.event_entries set event_id = '10000000-0000-0000-0000-000000000006' where athlete_id = 'i1'$$,
  '42501', null, 'rider: cannot move an entry to another event');

delete from public.event_entries where event_id = '10000000-0000-0000-0000-000000000006' and athlete_id = 'i1';
delete from public.event_entries where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i2';
delete from public.event_entries where event_id = '10000000-0000-0000-0000-000000000003' and athlete_id = 'i1';

select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date) values ('race', 'Mine', '2027-05-01', '2027-05-01')$$,
  '42501', null, 'rider: cannot create events');
update public.events set title = 'Renamed' where title = 'Open Race';
delete from public.events where title = 'Team Meeting';
reset role;

select is(
  (select comment from public.event_entries where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i1'),
  'Train from Leipzig', 'rider: edited her own comment');
select is(
  (select comment from public.event_entries where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i2'),
  'Driving from Halle', 'rider: a teammate''s comment is untouched');
select is(
  (select comment from public.event_entries where event_id = '10000000-0000-0000-0000-000000000003' and athlete_id = 'i1'),
  null, 'rider: no comment changes once the event has started');
select is(
  (select count(*)::int from public.event_entries where event_id = '10000000-0000-0000-0000-000000000006'),
  0, 'rider: withdrew herself before the start');
select is(
  (select count(*)::int from public.event_entries where event_id = '10000000-0000-0000-0000-000000000001' and athlete_id = 'i2'),
  1, 'rider: cannot withdraw a teammate');
select is(
  (select count(*)::int from public.event_entries where event_id = '10000000-0000-0000-0000-000000000003' and athlete_id = 'i1'),
  1, 'rider: cannot withdraw once the event has started');
select is((select count(*)::int from public.events where title = 'Open Race'), 1, 'rider: cannot rename events');
select is((select count(*)::int from public.events where title = 'Team Meeting'), 1, 'rider: cannot delete events');

-- Viewer -----------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.events), 6, 'viewer: reads events');
select is((select count(*)::int from public.event_roster()), 4, 'viewer: reads who is going');
select throws_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000001', 'i3')$$,
  '42501', null, 'viewer: cannot add riders');
select throws_ok(
  $$insert into public.events (kind, title, start_date, end_date) values ('race', 'V', '2027-05-01', '2027-05-01')$$,
  '42501', null, 'viewer: cannot create events');
reset role;

-- Coach ------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$insert into public.events (kind, title, start_date, end_date, takes_sign_ups, description, travel)
    values ('training_camp', 'Calpe Camp', '2027-01-10', '2027-01-20', true, 'Base camp.', 'Fly BER to ALC on 10 January.')$$,
  'coach: creates an event');
select lives_ok(
  $$update public.events set status = 'cancelled' where title = 'Open Race'$$,
  'coach: cancels an event');
select lives_ok(
  $$insert into public.event_entries (event_id, athlete_id) values ('10000000-0000-0000-0000-000000000004', 'i3')$$,
  'coach: adds a rider to a past event');
select lives_ok(
  $$delete from public.event_entries where event_id = '10000000-0000-0000-0000-000000000003' and athlete_id = 'i1'$$,
  'coach: removes a rider from an event that has started');
select is((select count(*)::int from public.event_entries where event_id = '10000000-0000-0000-0000-000000000003'), 0,
  'coach: the removal took effect');
select lives_ok($$delete from public.events where title = 'Past Camp'$$, 'coach: deletes an event');
reset role;

select is((select count(*)::int from public.event_entries where event_id = '10000000-0000-0000-0000-000000000004'), 0,
  'deleting an event deletes its entries');

-- Outsider and anon --------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
select is_empty('select * from public.events', 'outsider: no events');
select is_empty('select * from public.event_roster()', 'outsider: no roster');
reset role;

set local role anon;
select throws_ok($$select * from public.events$$, '42501', null, 'anon: no events');
reset role;

select * from finish();
rollback;
