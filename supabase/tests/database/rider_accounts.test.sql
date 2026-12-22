-- Rider accounts (TODO 13.1, KB §5): a rider reads her own account and nothing
-- else. The sweep counts the rows a role sees in every public table and view,
-- so a future staff table that forgets its policy fails here too.
begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com');
create extension if not exists pgtap with schema extensions;

select plan(32);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email, last_sign_in_at) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local', null),
  ('00000000-0000-0000-0000-000000000003', 'medical@test.local', null),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local', null),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local', '2026-12-10 08:00+00'),
  ('00000000-0000-0000-0000-000000000007', 'rider.two@test.local', null);

insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000003', 'medical'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');

insert into public.athletes (id, name) values
  ('i1', 'Rider One'), ('i2', 'Rider Two'), ('i3', 'Rider Three');
insert into public.activities (id, athlete_id, start_date_local, raw)
values ('a1', 'i1', '2026-10-01 09:00', '{"type": "Ride", "icu_average_watts": 210}');
insert into public.wellness (athlete_id, date, raw) values ('i1', '2026-10-02', '{"ctl": 60}');
insert into public.power_curves (athlete_id, as_of, time_window, secs, watts, wkg)
values ('i1', '2026-10-19', '84d', '{300}', '{280}', '{4.8}');
insert into public.anthropometrics (athlete_id, date, weight_kg) values ('i1', '2026-09-01', 58);
insert into public.power_tests (athlete_id, test_date, method, durations_s, watts)
values ('i1', '2026-10-01', 'ftp_20min', '{1200}', '{270}');
insert into public.rider_profiles (athlete_id, date_of_birth) values ('i1', '2001-05-04');
-- A teammate's details: hidden from Rider One.
insert into public.rider_contact (athlete_id, location) values ('i2', 'Halle');
insert into public.consents (athlete_id, scope, policy_version, granted_at)
values ('i1', 'cycle_data', 'v1', now() - interval '30 days');

-- A teammate's kit order and the payment details: hidden from Rider One.
insert into public.kit_rounds (id, name, closes_at)
values ('10000000-0000-0000-0000-000000000000', 'Test Round', now() + interval '1 day');
insert into public.kit_payment_details (round_id, account_holder, iban)
values ('10000000-0000-0000-0000-000000000000', 'Test Team', 'DE00TEST00000000000000');
insert into public.kit_products (id, name, sizes, price_cents)
values ('20000000-0000-0000-0000-000000000001', 'Test Jersey', '{S}', 4000);
insert into public.kit_participants (id, round_id, athlete_id)
values ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000000', 'i2');
insert into public.kit_orders (id, participant_id)
values ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002');
insert into public.kit_order_lines (order_id, product_id, team_kit, size, quantity, unit_price_cents)
values ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', false, 'S', 1, 4000);
insert into public.kit_minimum_choices (round_id, product_id, choice)
values ('10000000-0000-0000-0000-000000000000', '20000000-0000-0000-0000-000000000001', 'order_anyway');
update public.kit_rounds set confirmed_at = now() where name = 'Test Round';

insert into public.rider_accounts (user_id, athlete_id, created_by) values
  ('00000000-0000-0000-0000-000000000006', 'i1', '00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000007', 'i2', '00000000-0000-0000-0000-000000000001');

-- Rows the current role sees in every public table and view, and in every
-- staff function that returns rows. Left out: what riders may read (their
-- account, the calendar, the kit round and products), each tested in its own file.
create function public.test_rows_visible()
returns text[]
language plpgsql
as $$
declare
  rel record;
  n bigint;
  seen text[] := '{}';
begin
  for rel in
    select c.relname from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
     where ns.nspname = 'public' and c.relkind in ('r', 'v', 'm')
       and c.relname not in ('rider_accounts', 'events', 'event_entries', 'kit_rounds', 'v_kit_rounds', 'kit_products')
     order by c.relname
  loop
    begin
      execute format('select count(*) from public.%I', rel.relname) into n;
      if n > 0 then seen := seen || format('%s: %s', rel.relname, n); end if;
    exception when insufficient_privilege then
      null; -- no grant at all is as closed as no rows
    end;
  end loop;
  for rel in select unnest(array[
    'staff_power_tests()', 'staff_cp_estimates()', 'staff_eftp_weekly()',
    'staff_power_profile(current_date)', 'staff_durability_profile(current_date)',
    'rider_access_overview()'
  ]) as fn
  loop
    execute format('select count(*) from public.%s', rel.fn) into n;
    if n > 0 then seen := seen || format('%s: %s', rel.fn, n); end if;
  end loop;
  return seen;
end;
$$;
grant execute on function public.test_rows_visible() to authenticated;

-- The sweep finds data when there is data to find.
select ok(cardinality(public.test_rows_visible()) >= 10, 'postgres: the sweep sees the fixtures');
select is((select count(*)::int from unnest(public.test_rows_visible()) seen where seen like '%kit%'), 7,
  'postgres: and the kit participants, orders, lines, both order views, choices and payment details among them');

-- Schema --------------------------------------------------------------------------

select col_is_pk('public', 'rider_accounts', 'user_id', 'rider_accounts: one row per login');
select col_is_unique('public', 'rider_accounts', 'athlete_id', 'rider_accounts: one login per rider');

select throws_ok(
  $$insert into public.rider_accounts (user_id, athlete_id) values ('00000000-0000-0000-0000-000000000001', 'i3')$$,
  '23514', null, 'a staff login cannot become a rider');
select throws_ok(
  $$insert into public.staff (user_id, role) values ('00000000-0000-0000-0000-000000000006', 'viewer')$$,
  '23514', null, 'a rider login cannot become staff');
select ok(public.has_active_consent('i1', 'cycle_data'), 'postgres: has_active_consent still answers');

-- Rider -----------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;
select is(public.is_rider(), true, 'rider: is_rider');
select is(public.is_staff(), false, 'rider: not staff');
select is(public.current_athlete_id(), 'i1', 'rider: current_athlete_id is her athlete');
select results_eq(
  $$select user_id, athlete_id from public.rider_accounts$$,
  $$values ('00000000-0000-0000-0000-000000000006'::uuid, 'i1')$$,
  'rider: reads her own account only');
select is(public.test_rows_visible(), '{}'::text[], 'rider: sees no row in any staff table, view or function');
select is(public.has_active_consent('i1', 'cycle_data'), false, 'rider: has_active_consent tells her nothing');
select throws_ok(
  $$insert into public.rider_accounts (user_id, athlete_id) values ('00000000-0000-0000-0000-000000000006', 'i3')$$,
  '42501', null, 'rider: cannot add an account');
select throws_ok(
  $$update public.rider_accounts set athlete_id = 'i3'$$,
  '42501', null, 'rider: cannot move her account to another athlete');
select throws_ok(
  $$delete from public.rider_accounts$$,
  '42501', null, 'rider: cannot delete accounts');
reset role;

-- Viewer ------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select is(public.is_rider(), false, 'viewer: not a rider');
select is_empty('select * from public.rider_accounts', 'viewer: reads no rider accounts');
select is_empty('select * from public.rider_access_overview()', 'viewer: no rider access overview');
select is(public.has_active_consent('i1', 'cycle_data'), false, 'viewer: has_active_consent tells nothing');
select ok(cardinality(public.test_rows_visible()) >= 5, 'viewer: still reads staff data');
reset role;

-- Medical -----------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
select is(public.has_active_consent('i1', 'cycle_data'), true, 'medical: has_active_consent answers');
reset role;

-- Coach -------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is(public.is_rider(), false, 'coach: not a rider');
select is(public.current_athlete_id(), null, 'coach: no athlete');
select is((select count(*)::int from public.rider_accounts), 2, 'coach: reads every rider account');
select results_eq(
  $$select athlete_id, name, user_id, email, last_sign_in_at from public.rider_access_overview()$$,
  $$values
    ('i1', 'Rider One', '00000000-0000-0000-0000-000000000006'::uuid, 'rider.one@test.local', '2026-12-10 08:00+00'::timestamptz),
    ('i3', 'Rider Three', null, null, null),
    ('i2', 'Rider Two', '00000000-0000-0000-0000-000000000007'::uuid, 'rider.two@test.local', null)$$,
  'coach: overview lists every athlete with her login and last sign-in');
select throws_ok(
  $$insert into public.rider_accounts (user_id, athlete_id) values ('00000000-0000-0000-0000-000000000004', 'i3')$$,
  '42501', null, 'coach: accounts are created by the Edge Function, not the browser');
reset role;

-- Anon --------------------------------------------------------------------------------

set local role anon;
select throws_ok($$select * from public.rider_accounts$$, '42501', null, 'anon: no rider accounts');
select throws_ok($$select public.is_rider()$$, '42501', null, 'anon: cannot call is_rider');
select throws_ok($$select * from public.rider_access_overview()$$, '42501', null, 'anon: no overview');
reset role;

-- Removing a login removes the account -------------------------------------------------

delete from auth.users where id = '00000000-0000-0000-0000-000000000007';
select is((select count(*)::int from public.rider_accounts where athlete_id = 'i2'), 0,
  'deleting the login deletes the rider account');
delete from public.athletes where id = 'i1';
select is((select count(*)::int from public.rider_accounts), 0,
  'deleting the athlete deletes her rider account');

select * from finish();
rollback;
