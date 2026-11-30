begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com');
create extension if not exists pgtap with schema extensions;

select plan(27);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000005', 'outsider@test.local');

insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');

insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two');
insert into public.anthropometrics (athlete_id, date, weight_kg) values ('i1', '2026-11-01', 60);

insert into public.activities (id, athlete_id, start_date_local, raw) values
  ('r1', 'i1', '2026-11-20T09:00:00',
   '{"race": true, "icu_rolling_cp": 238, "icu_rolling_w_prime": 15000, "icu_max_wbal_depletion": 9000}'),
  ('r2', 'i1', '2026-11-22T09:00:00',
   '{"race": false, "trainer": true, "icu_rolling_cp": 240, "icu_rolling_w_prime": 15000, "icu_max_wbal_depletion": 14000}');

insert into public.activity_power_curves (activity_id, athlete_id, start_date_local, secs, watts) values
  ('r1', 'i1', '2026-11-20T09:00:00', '{60,180,300,1200}', '{420,320,290,250}'),
  ('r2', 'i1', '2026-11-22T09:00:00', '{180,1200}', '{310,252}'),
  -- No activity row (e.g. a manual upload) and outside the window.
  ('r3', 'i2', '2026-08-01T09:00:00', '{180}', '{280}');

insert into public.rider_cp_estimates
  (athlete_id, as_of, status, confidence, cp_w, w_prime_j, ftp_w, efforts, reasons, window_days, model_version)
values
  ('i1', '2026-11-30', 'ok', 'high', 240, 15000, 239.875,
   '[{"activityId": "r1", "date": "2026-11-20", "durationS": 180, "watts": 320}]', '{}', 60, 'cp60-1'),
  ('i2', '2026-11-30', 'none', null, null, null, null, '[]', '{"not enough efforts", "no body mass"}', 60, 'cp60-1');

-- Schema, checks and priors ---------------------------------------------------------

select has_table('public', 'rider_cp_estimates', 'rider_cp_estimates exists');
select has_view('public', 'v_cp_estimates', 'v_cp_estimates exists');
select enum_has_labels('public', 'cp_estimate_status',
  array['ok', 'needs_review', 'fallback', 'stale', 'none'], 'estimate statuses');
select enum_has_labels('public', 'cp_estimate_confidence', array['high', 'medium', 'low'],
  'estimate confidence levels');
select throws_ok(
  $$insert into public.rider_cp_estimates (athlete_id, as_of, status, confidence, window_days, model_version)
    values ('i1', '2026-11-29', 'ok', 'high', 60, 'cp60-1')$$,
  '23514', null, 'an ok estimate has values');
select throws_ok(
  $$insert into public.rider_cp_estimates (athlete_id, as_of, status, confidence, cp_w, w_prime_j, ftp_w, window_days, model_version)
    values ('i1', '2026-11-29', 'none', null, 240, 15000, 240, 60, 'cp60-1')$$,
  '23514', null, 'a none estimate has no values');
select throws_ok(
  $$insert into public.rider_cp_estimates (athlete_id, as_of, status, confidence, window_days, model_version, efforts)
    values ('i1', '2026-11-29', 'none', null, 60, 'cp60-1', '{}')$$,
  '23514', null, 'efforts are a list');
select is((select count(*)::int from public.model_priors where key like 'cp60.%'), 14,
  'the 14 cp60 priors are seeded');
select is((select count(*)::int from public.model_priors where key like 'curve.%'), 4,
  'the 4 curve priors are seeded');
select is((select value from public.model_priors where key = 'curve.tcp_max_s'), '1800'::jsonb,
  'TCPmax is 1,800 s');
select is((select status::text from public.model_priors where key = 'curve.tcp_max_s'), 'source',
  'TCPmax is a source value');
select is((select icu_rolling_cp from public.activities where id = 'r1'), 238::numeric,
  'activities: icu_rolling_cp from raw');

-- ride_power_points (service role) ----------------------------------------------------

set local role service_role;
select results_eq(
  $$select activity_id, duration_s, watts, race, trainer, maximal_wbal
      from public.ride_power_points('2026-10-01', '2026-11-30', '{180,240,1200}')
     order by activity_id, duration_s$$,
  $$values ('r1', 180, 320::numeric, true, false, false), ('r1', 1200, 250::numeric, true, false, false),
           ('r2', 180, 310::numeric, false, true, true), ('r2', 1200, 252::numeric, false, true, true)$$,
  'service role: one row per ride and duration in its curve, with race, trainer and W′bal flags');
select is(
  (select count(*)::int from public.ride_power_points('2026-07-01', '2026-11-30', '{180}') where activity_id = 'r3'),
  1, 'service role: a curve without an activity row still counts, not maximal');
reset role;

-- Viewer: reads estimates with W/kg, never kg, never writes ------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select results_eq(
  $$select cp_wkg, ftp_wkg, w_prime_jkg from public.v_cp_estimates where athlete_id = 'i1'$$,
  $$values (4.00::numeric, 4.00::numeric, 250::numeric)$$,
  'viewer: CP, FTP and W′ per kg from the body mass on the day');
select is((select cp_wkg from public.v_cp_estimates where athlete_id = 'i2'), null::numeric,
  'viewer: no W/kg without a body mass');
select is((select count(*)::int from public.rider_cp_estimates), 2, 'viewer: reads estimates');
select hasnt_column('public', 'v_cp_estimates', 'weight_kg', 'v_cp_estimates exposes no kg');
select throws_ok(
  $$insert into public.rider_cp_estimates (athlete_id, as_of, status, window_days, model_version)
    values ('i2', '2026-11-29', 'none', 60, 'cp60-1')$$,
  '42501', null, 'viewer: cannot write estimates');
select throws_ok(
  $$select * from public.ride_power_points('2026-10-01', '2026-11-30', '{180}')$$,
  '42501', null, 'viewer: cannot call ride_power_points');
select is((select icu_max_wbal_depletion from public.activities where id = 'r1'), 9000::numeric,
  'viewer: reads the new activity columns');
reset role;

-- Coach: reads, never writes ------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.v_cp_estimates), 2, 'coach: reads estimates');
select lives_ok($$delete from public.rider_cp_estimates$$, 'coach: a delete runs');
select is((select count(*)::int from public.rider_cp_estimates), 2, 'coach: but removes nothing');
reset role;

-- Not staff ------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
select is_empty('select 1 from public.v_cp_estimates', 'outsider: reads no estimates through the view');
select is_empty('select 1 from public.rider_cp_estimates', 'outsider: reads no estimate rows');
reset role;

set local role anon;
select throws_ok($$select 1 from public.rider_cp_estimates$$, '42501', null, 'anon: no access');
reset role;

select * from finish();
rollback;
