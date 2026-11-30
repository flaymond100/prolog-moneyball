begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history cascade;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- Fixture 9 of the metrics v2 build guide, the same numbers as capacity.test.ts:
-- 50 kg, so 250 W is 5.0 W/kg, 230 W is 4.6 W/kg and 245 W is 4.9 W/kg.
insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two');
insert into public.anthropometrics (athlete_id, date, weight_kg) values
  ('i1', current_date - 400, 50), ('i2', current_date - 400, 50);
insert into public.activity_power_curves (activity_id, athlete_id, start_date_local, secs, watts) values
  ('old', 'i1', current_date - 210 + time '09:00', '{5}', '{250}'),
  ('new', 'i1', current_date - 10 + time '09:00', '{5}', '{230}'),
  ('mid', 'i2', current_date - 120 + time '09:00', '{5}', '{245}'),
  ('gone', 'i2', current_date - 365 + time '09:00', '{5}', '{400}');

select has_column('public', 'rider_ratings', 'capacity_value', 'rider_ratings: capacity value (TODO 12.7)');
select has_column('public', 'rider_ratings', 'capacity_rating', 'rider_ratings: capacity rating (TODO 12.7)');
select is((select count(*)::int from public.model_priors where key like 'capacity.%'), 3,
  'the three capacity priors are seeded');

set local role service_role;
select is(
  (select round(capacity_wkg, 3) from public.power_profile(current_date) where athlete_id = 'i1' and attribute = 'p5s'),
  4.600, 'fixture 9: the current 4.6 W/kg beats 5.0 W/kg from 210 days ago (4.569)');
select is(
  (select round(capacity_w, 1) from public.power_profile(current_date) where athlete_id = 'i1' and attribute = 'p5s'),
  230.0, 'capacity in watts follows the same rule');
select is(
  (select round(capacity_wkg, 3) from public.power_profile(current_date - 1) where athlete_id = 'i1' and attribute = 'p5s'),
  4.600, 'a day earlier the old effort still discounts below the new one');
select is(
  (select round(capacity_wkg, 3) from public.power_profile(current_date) where athlete_id = 'i2' and attribute = 'p5s'),
  4.779, 'fixture 9: 4.9 W/kg from 120 days ago, 5 weeks beyond the grace days, is 4.779');
select is(
  (select best_84d_wkg from public.power_profile(current_date) where athlete_id = 'i2' and attribute = 'p5s'),
  null, 'the current lens is unchanged: no ride in the last 84 days');
select is(
  (select round(capacity_wkg, 3) from public.power_profile(current_date - 11) where athlete_id = 'i1' and attribute = 'p5s'),
  round(5.0 * power(0.995, 16), 3),
  'eleven days earlier the new ride is in the future and the old one is 199 days old: 16 full weeks');
reset role;

select * from finish();
rollback;
