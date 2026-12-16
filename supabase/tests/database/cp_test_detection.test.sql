begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com');
create extension if not exists pgtap with schema extensions;

select plan(17);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000005', 'outsider@test.local');

insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');

insert into public.athletes (id, name) values ('i1', 'Rider One');
insert into public.activities (id, athlete_id, start_date_local, raw) values
  ('r1', 'i1', '2026-12-15T09:00:00', '{"name": "Zwift #cptest"}'),
  ('r2', 'i1', '2026-12-14T09:00:00', '{"name": "Morning Ride"}');

insert into public.power_tests (athlete_id, test_date, method, durations_s, watts, activity_id, source)
values ('i1', '2026-12-15', 'cp', '{180,720}', '{300,240}', 'r1', 'auto');
insert into public.power_test_detections
  (activity_id, athlete_id, ride_date, trigger, outcome, reason, power_test_id)
values
  ('r1', 'i1', '2026-12-15', 'hashtag', 'saved', null, (select id from public.power_tests)),
  ('r2', 'i1', '2026-12-14', 'workout', 'skipped', 'no 12-min effort in the ride', null);

-- Setting -------------------------------------------------------------------------

select is(
  (select value from public.app_settings where key = 'cp_test_detection'),
  '{"workout_name": "CP Test Day", "hashtag": "#cptest", "durations_s": [180, 720]}'::jsonb,
  'the detection setting is seeded with CP Test Day, #cptest, 3 and 12 min');
select throws_ok(
  $$update public.app_settings set value = '{"workout_name": " ", "hashtag": "#cptest", "durations_s": [180, 720]}'
    where key = 'cp_test_detection'$$,
  '23514', null, 'the workout name is not empty');
select throws_ok(
  $$update public.app_settings set value = '{"workout_name": "CP Test Day", "hashtag": "#cptest", "durations_s": [180]}'
    where key = 'cp_test_detection'$$,
  '23514', null, 'the test has at least two efforts');

-- power_tests.source -----------------------------------------------------------------

select col_default_is('public', 'power_tests', 'source', 'manual'::text,
  'a test is manual unless the detection saved it');
select throws_ok(
  $$insert into public.power_tests (athlete_id, test_date, method, durations_s, watts, source)
    values ('i1', '2026-12-01', 'cp', '{180,720}', '{300,240}', 'import')$$,
  '23514', null, 'source is manual or auto');

-- power_test_detections ----------------------------------------------------------------

select has_table('public', 'power_test_detections', 'power_test_detections exists');
select throws_ok(
  $$insert into public.power_test_detections (activity_id, athlete_id, ride_date, trigger, outcome)
    values ('r2', 'i1', '2026-12-14', 'hashtag', 'saved')$$,
  '23505', null, 'each ride is looked at once');
select throws_ok(
  $$update public.power_test_detections set reason = null where activity_id = 'r2'$$,
  '23514', null, 'a skipped ride has a reason');
select throws_ok(
  $$update public.power_test_detections set trigger = 'name' where activity_id = 'r2'$$,
  '23514', null, 'the trigger is the workout or the hashtag');

-- Viewer: reads the source and the detections, never writes ----------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select is((select source from public.v_power_tests where activity_id = 'r1'), 'auto',
  'viewer: v_power_tests shows the source');
select results_eq(
  $$select activity_id, outcome from public.power_test_detections order by activity_id$$,
  $$values ('r1', 'saved'), ('r2', 'skipped')$$,
  'viewer: reads the detections');
select throws_ok(
  $$insert into public.power_test_detections (activity_id, athlete_id, ride_date, trigger, outcome, reason)
    values ('r2', 'i1', '2026-12-14', 'hashtag', 'skipped', 'x')$$,
  '42501', null, 'viewer: cannot write detections');
reset role;

-- Coach: deletes an auto test; the ride stays looked at ------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok($$delete from public.power_tests where source = 'auto'$$,
  'coach: deletes an auto-detected test');
select is_empty($$update public.power_test_detections set outcome = 'skipped', reason = 'x' returning 1$$,
  'coach: cannot change detections');
reset role;

select results_eq(
  $$select outcome, power_test_id from public.power_test_detections where activity_id = 'r1'$$,
  $$values ('saved'::text, null::uuid)$$,
  'the detection stays after its test is deleted, so the ride is not saved again');

delete from public.activities where id = 'r2';
select is_empty($$select 1 from public.power_test_detections where activity_id = 'r2'$$,
  'a deleted ride takes its detection with it');

-- Not staff ------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
select is_empty('select 1 from public.power_test_detections', 'outsider: reads no detections');
reset role;

select * from finish();
rollback;
