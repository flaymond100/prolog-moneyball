-- Athlete events and mandatory team events (TODO 13.8, KB §5, §12): a rider
-- proposes, edits and deletes only her own athlete events; only team events
-- are mandatory or on the website; the coach can promote an athlete event.
begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history, public.events cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
create extension if not exists pgtap with schema extensions;

select plan(22);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local'),
  ('00000000-0000-0000-0000-000000000007', 'rider.two@test.local');

insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');

insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two');

insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'),
  ('00000000-0000-0000-0000-000000000007', 'i2');

insert into public.events (id, kind, title, start_date, end_date, team_event, mandatory)
values ('20000000-0000-0000-0000-000000000001', 'race', 'Team Race', '2099-05-01', '2099-05-01', true, true);

-- Rules -------------------------------------------------------------------------

select throws_ok($$insert into public.events (kind, title, start_date, end_date, team_event, proposed_by, mandatory)
                   values ('race', 'X', '2099-01-01', '2099-01-01', false, 'i1', true)$$,
  '23514', null, 'an athlete event cannot be mandatory');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, team_event, proposed_by, on_website, public_slug)
                   values ('race', 'X', '2099-01-01', '2099-01-01', false, 'i1', true, 'x')$$,
  '23514', null, 'an athlete event cannot be on the website');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, team_event, proposed_by, public_note)
                   values ('race', 'X', '2099-01-01', '2099-01-01', false, 'i1', 'Public text')$$,
  '23514', null, 'an athlete event has no public text');

-- Rider One -----------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;

select lives_ok($$insert into public.events (id, kind, title, start_date, end_date, team_event, proposed_by, hotel)
                  values ('30000000-0000-0000-0000-000000000001', 'training_camp', 'Girls Camp', '2099-03-01', '2099-03-05',
                          false, 'i1', 'Shared flat')$$,
  'rider: proposes an athlete event with logistics');
select is((select created_by from public.events where id = '30000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-000000000006'::uuid, 'rider: created_by is her login');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, team_event, proposed_by)
                   values ('race', 'For Two', '2099-01-01', '2099-01-01', false, 'i2')$$,
  '42501', null, 'rider: cannot propose in a teammate''s name');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, proposed_by)
                   values ('race', 'Sneaky Team Race', '2099-01-01', '2099-01-01', 'i1')$$,
  '42501', null, 'rider: cannot create a team event');
select lives_ok($$update public.events set title = 'Girls Camp Mallorca' where id = '30000000-0000-0000-0000-000000000001'$$,
  'rider: edits her athlete event');
select is((select title from public.events where id = '30000000-0000-0000-0000-000000000001'), 'Girls Camp Mallorca',
  'rider: the edit is saved');
select throws_ok($$update public.events set team_event = true where id = '30000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'rider: cannot make her event a team event');
update public.events set title = 'Hacked' where id = '20000000-0000-0000-0000-000000000001';
select is((select title from public.events where id = '20000000-0000-0000-0000-000000000001'), 'Team Race',
  'rider: cannot edit a team event');
select lives_ok($$insert into public.event_entries (event_id, athlete_id, comment)
                  values ('30000000-0000-0000-0000-000000000001', 'i1', 'Organising')$$,
  'rider: signs up for her own event');
select results_eq('select name from public.event_proposers()', array['Rider One'], 'rider: reads who proposed it');
reset role;

-- Rider Two -----------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000007", "role": "authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.events), 2, 'teammate: sees the team and the athlete event');
update public.events set title = 'Hacked' where id = '30000000-0000-0000-0000-000000000001';
delete from public.events where id = '30000000-0000-0000-0000-000000000001';
select is((select title from public.events where id = '30000000-0000-0000-0000-000000000001'), 'Girls Camp Mallorca',
  'teammate: cannot edit or delete someone else''s athlete event');
select lives_ok($$insert into public.event_entries (event_id, athlete_id) values ('30000000-0000-0000-0000-000000000001', 'i2')$$,
  'teammate: signs up for it');
reset role;

-- Viewer ----------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select results_eq('select name from public.event_proposers()', array['Rider One'], 'viewer: reads who proposed it');
select throws_ok($$insert into public.events (kind, title, start_date, end_date, team_event, proposed_by)
                   values ('race', 'X', '2099-01-01', '2099-01-01', false, 'i1')$$,
  '42501', null, 'viewer: cannot propose an event');
reset role;

-- Coach --------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok($$update public.events set team_event = true, mandatory = true where id = '30000000-0000-0000-0000-000000000001'$$,
  'coach: makes the athlete event a mandatory team event');
select is((select count(*)::int from public.event_entries where event_id = '30000000-0000-0000-0000-000000000001'), 2,
  'coach: its sign-ups stay');
reset role;

-- Rider One again: it is a team event now ------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;
delete from public.events where id = '30000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.events where id = '30000000-0000-0000-0000-000000000001'), 1,
  'rider: cannot delete it once it is a team event');
reset role;

select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok('select * from public.event_proposers()', '42501', null, 'anon: no proposers');
reset role;

select * from finish();
rollback;
