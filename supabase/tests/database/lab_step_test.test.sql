begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history cascade;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000002', 'analyst@test.local');
insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000002', 'analyst');
insert into public.athletes (id, name) values ('i1', 'Rider One');

-- Range checks (KB §10) -------------------------------------------------------

select lives_ok($$
  insert into public.lab_tests (athlete_id, test_date, method, lactate_measured, lt1_w, lt1_hr, lt2_w, lt2_hr, map_w, hr_max)
  values ('i1', '2026-01-01', 'lab_step_test', true, 50, 100, 50, 100, 100, 100)
$$, 'lower bounds are accepted');
select lives_ok($$
  insert into public.lab_tests (athlete_id, test_date, method, lactate_measured, lt1_w, lt1_hr, lt2_w, lt2_hr, map_w, hr_max)
  values ('i1', '2026-02-01', 'lab_step_test', false, 450, 220, 450, 220, 600, 220)
$$, 'upper bounds are accepted');

select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, lt1_w) values ('i1', '2026-03-01', 'lab_step_test', 40)$$,
  '23514', 'LT1 (W) must be between 50 and 450 (got 40).', 'LT1 out of range');
select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, lt1_hr) values ('i1', '2026-03-01', 'lab_step_test', 230)$$,
  '23514', 'LT1 heart rate (bpm) must be between 100 and 220 (got 230).', 'LT1 heart rate out of range');
select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, lt2_w) values ('i1', '2026-03-01', 'lab_step_test', 460)$$,
  '23514', 'LT2 (W) must be between 50 and 450 (got 460).', 'LT2 out of range');
select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, lt2_hr) values ('i1', '2026-03-01', 'lab_step_test', 90)$$,
  '23514', 'LT2 heart rate (bpm) must be between 100 and 220 (got 90).', 'LT2 heart rate out of range');
select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, map_w) values ('i1', '2026-03-01', 'lab_step_test', 650)$$,
  '23514', 'MAP (W) must be between 100 and 600 (got 650).', 'MAP out of range');
select throws_ok($$insert into public.lab_tests (athlete_id, test_date, method, hr_max) values ('i1', '2026-03-01', 'lab_step_test', 99)$$,
  '23514', 'Max heart rate (bpm) must be between 100 and 220 (got 99).', 'max heart rate out of range');

-- A step test and an INSCYD test can share a day: the unique key includes the method.
select lives_ok($$insert into public.lab_tests (athlete_id, test_date, method) values ('i1', '2026-01-01', 'inscyd_lab')$$,
  'a step test and an INSCYD test on the same day');

-- On one day a measured test sorts before the modelled field test (ratings tie-break).
select ok('lab_step_test'::public.lab_test_method < 'inscyd_ppd_field'::public.lab_test_method,
  'step tests sort before modelled field tests');

-- Client roles read the new columns (column-level grants) -----------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is(
  (select lt2_w from public.lab_tests where test_date = '2026-02-01'), 450::numeric,
  'analyst: reads LT2');
select is(
  (select count(*)::int from public.lab_tests
    where lactate_measured is not null and lt1_w is not null and lt1_hr is not null and lt2_hr is not null
      and map_w is not null and hr_max is not null),
  2, 'analyst: reads lactate, LT1, heart rates and MAP');
reset role;

select * from finish();
rollback;
