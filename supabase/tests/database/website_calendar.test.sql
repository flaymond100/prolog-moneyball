-- The public race calendar (TODO 13.7, KB §11–12): anyone reads ticked,
-- planned events through website_races(), with public fields only; the
-- events table itself stays closed to anon.
begin;
-- Start from an empty calendar: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.events cascade;
create extension if not exists pgtap with schema extensions;

select plan(13);

insert into public.events (kind, title, start_date, end_date, on_website, public_slug, public_type,
                           public_facts, public_note, description, hotel, status)
values
  ('race', 'Rad am Ring', '2027-07-24', '2027-07-24', true, 'rad-am-ring', 'Road race',
   '75 or 150 km', 'Laps of the Nordschleife.', 'Entry €80 until 31 January', 'Hotel Eifel', 'planned'),
  ('race', 'Bundesliga Ittersdorf', '2027-04-25', '2027-04-25', true, 'bundesliga-ittersdorf', null,
   null, null, null, null, 'planned'),
  ('race', 'Reserve Race', '2027-05-01', '2027-05-01', false, null, null, null, null, null, null, 'planned'),
  ('race', 'Cancelled Race', '2027-06-01', '2027-06-01', true, 'cancelled-race', null, null, null, null, null,
   'cancelled'),
  ('training_camp', 'Camp', '2027-02-01', '2027-02-10', false, null, null, null, null, null, null, 'planned');

-- Rules -------------------------------------------------------------------------

select throws_ok($$insert into public.events (kind, title, start_date, end_date, on_website)
                   values ('race', 'No Slug', '2027-01-01', '2027-01-01', true)$$,
  '23514', null, 'an event on the website needs a slug');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, public_slug)
                   values ('race', 'Bad Slug', '2027-01-01', '2027-01-01', 'Rad am Ring')$$,
  '23514', null, 'a slug is lower case letters, digits and single hyphens');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, public_slug)
                   values ('race', 'Same Slug', '2027-01-01', '2027-01-01', 'rad-am-ring')$$,
  '23505', null, 'slugs are unique');
select lives_ok($$insert into public.events (kind, title, start_date, end_date)
                  values ('meeting', 'No Slug Needed', '2027-01-02', '2027-01-02')$$,
  'events off the website need no slug');

-- Anonymous visitors ----------------------------------------------------------------

select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;

select results_eq(
  'select slug from public.website_races()',
  array['bundesliga-ittersdorf', 'rad-am-ring'],
  'anon: only ticked, planned events, in date order');
select is(
  (select row(title, type, facts, note, start_date)::text from public.website_races() where slug = 'rad-am-ring'),
  row('Rad am Ring', 'Road race', '75 or 150 km', 'Laps of the Nordschleife.', '2027-07-24'::date)::text,
  'anon: the public fields');
select is(
  (select count(*)::int from information_schema.routines r
     join information_schema.parameters p on p.specific_name = r.specific_name
    where r.routine_schema = 'public' and r.routine_name = 'website_races'
      and p.parameter_mode = 'OUT' and p.parameter_name in ('description', 'hotel', 'travel', 'schedule', 'other_info')),
  0, 'the function returns no description or logistics');
select throws_ok('select * from public.events', '42501', null, 'anon: no access to the events table');
select throws_ok('select * from public.event_roster()', '42501', null, 'anon: no roster');
reset role;

-- Signed-in roles can call it too -------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000009", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.website_races()), 2, 'authenticated (not staff): same public list');
select is_empty('select 1 from public.events', 'authenticated (not staff): still no events table');
reset role;

select ok(has_function_privilege('anon', 'public.website_races()', 'execute'), 'anon may execute website_races');
select ok(not has_function_privilege('anon', 'public.event_roster()', 'execute'), 'anon may not execute event_roster');

select * from finish();
rollback;
