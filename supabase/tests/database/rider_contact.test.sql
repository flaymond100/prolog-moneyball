-- Rider profile basics (TODO 13.4, KB §5, §12): rider_contact, the rider's
-- own profile, avatars in event_roster(), and the avatars bucket's policies.
begin;
-- Start from an empty squad: the synthetic seed (supabase/seed.sql) is rolled back with the test.
truncate public.athletes, public.sync_runs, public.edit_history, public.events cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com');
-- The Storage API sets this before deleting; set it here so the delete
-- policies, not storage's own guard, decide.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'avatars';
create extension if not exists pgtap with schema extensions;

select plan(38);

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
insert into public.rider_profiles (athlete_id, date_of_birth, contract_end) values
  ('i1', '2001-05-04', '2027-12-31');

insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'),
  ('00000000-0000-0000-0000-000000000007', 'i2');

insert into public.rider_contact (athlete_id, location, instagram, avatar_path)
values ('i2', 'Halle', 'rider.two', 'i2/avatar-1.jpg');

insert into public.events (id, kind, title, start_date, end_date)
values ('10000000-0000-0000-0000-000000000001', 'race', 'Race', current_date + 30, current_date + 30);
insert into public.event_entries (event_id, athlete_id) values
  ('10000000-0000-0000-0000-000000000001', 'i2');

insert into storage.objects (bucket_id, name) values ('avatars', 'i2/avatar-1.jpg');

-- Schema and bucket -------------------------------------------------------------------

select col_is_pk('public', 'rider_contact', 'athlete_id', 'rider_contact: one row per rider');
select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'$$,
  $$values (false, 2097152::bigint, array['image/jpeg', 'image/png', 'image/webp'])$$,
  'avatars: private, 2 MB, images only');
select throws_ok(
  $$insert into public.rider_contact (athlete_id, instagram) values ('i1', '@rider one')$$,
  '23514', null, 'an Instagram handle has Instagram''s characters only, no @');
select throws_ok(
  $$insert into public.rider_contact (athlete_id, avatar_path) values ('i1', 'i2/avatar.jpg')$$,
  '23514', null, 'an avatar path stays in the rider''s own folder');
select throws_ok(
  $$insert into public.rider_contact (athlete_id, location) values ('i1', repeat('x', 101))$$,
  '23514', null, 'a location is at most 100 characters');

-- Rider One (i1) ------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000006", "role": "authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select athlete_id, name, date_of_birth, location from public.my_rider_profile()$$,
  $$values ('i1', 'Rider One', '2001-05-04'::date, null::text)$$,
  'rider: reads her own name and date of birth');
select is_empty($$select * from public.rider_profiles$$,
  'rider: rider_profiles stays closed (contract end, type override)');
select is_empty('select * from public.rider_contact', 'rider: a teammate''s location and Instagram stay hidden');
select results_eq(
  $$select name, avatar_path from public.event_roster()$$,
  $$values ('Rider Two', 'i2/avatar-1.jpg')$$,
  'rider: sees a teammate''s name and avatar on events');

select lives_ok(
  $$insert into public.rider_contact (athlete_id, location, instagram) values ('i1', 'Leipzig', 'rider_one')$$,
  'rider: adds her own details');
select lives_ok(
  $$update public.rider_contact set location = 'Dresden', avatar_path = 'i1/avatar-2.jpg' where athlete_id = 'i1'$$,
  'rider: updates her own details');
select throws_ok(
  $$insert into public.rider_contact (athlete_id, location) values ('i2', 'Hacked')$$,
  '42501', null, 'rider: cannot add a teammate''s details');
update public.rider_contact set location = 'Hacked' where athlete_id = 'i2';
delete from public.rider_contact where athlete_id = 'i1';
select is((select count(*)::int from public.rider_contact), 1,
  'rider: has no delete; she clears fields instead');
select results_eq(
  $$select location, instagram, avatar_path from public.my_rider_profile()$$,
  $$values ('Dresden', 'rider_one', 'i1/avatar-2.jpg')$$,
  'rider: her profile shows what she saved');

-- Storage: own folder only.
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'i1/avatar-2.jpg')$$,
  'rider: uploads into her own folder');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'i2/avatar-9.jpg')$$,
  '42501', null, 'rider: cannot upload into a teammate''s folder');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'avatar.jpg')$$,
  '42501', null, 'rider: cannot upload outside a folder');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 2,
  'rider: sees every avatar');
delete from storage.objects where bucket_id = 'avatars' and name = 'i2/avatar-1.jpg';
update storage.objects set name = 'i1/stolen.jpg' where bucket_id = 'avatars' and name = 'i2/avatar-1.jpg';
select lives_ok(
  $$delete from storage.objects where bucket_id = 'avatars' and name = 'i1/avatar-2.jpg'$$,
  'rider: deletes her own avatar');
reset role;

select is((select location from public.rider_contact where athlete_id = 'i2'), 'Halle',
  'rider: a teammate''s details are untouched');
select is((select count(*)::int from storage.objects where name = 'i2/avatar-1.jpg'), 1,
  'rider: cannot delete or move a teammate''s avatar');
select is((select count(*)::int from storage.objects where name = 'i1/avatar-2.jpg'), 0,
  'rider: her own avatar is gone');

-- Viewer ---------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.rider_contact), 2, 'viewer: reads every rider''s details');
select is_empty('select * from public.my_rider_profile()', 'viewer: has no rider profile');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'viewer: sees avatars');
update public.rider_contact set location = 'Viewer' where athlete_id = 'i2';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'i1/x.jpg')$$,
  '42501', null, 'viewer: cannot upload avatars');
reset role;
select is((select location from public.rider_contact where athlete_id = 'i2'), 'Halle',
  'viewer: cannot change details');

-- Coach -----------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$update public.rider_contact set avatar_path = null, instagram = null where athlete_id = 'i2'$$,
  'coach: clears an unsuitable avatar or handle');
select lives_ok(
  $$delete from storage.objects where bucket_id = 'avatars' and name = 'i2/avatar-1.jpg'$$,
  'coach: deletes an avatar file');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'i2/coach.jpg')$$,
  '42501', null, 'coach: does not upload for riders');
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'coach: the avatar file is gone');
select is((select avatar_path from public.rider_contact where athlete_id = 'i2'), null,
  'coach: the avatar is cleared');

-- Outsider and anon --------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
insert into storage.objects (bucket_id, name) select 'avatars', 'i1/back.jpg' where false;
select is_empty('select * from public.rider_contact', 'outsider: no rider details');
select is_empty('select * from public.my_rider_profile()', 'outsider: no rider profile');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('avatars', 'i1/x.jpg')$$,
  '42501', null, 'outsider: cannot upload');
reset role;

insert into storage.objects (bucket_id, name) values ('avatars', 'i1/back.jpg');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000005", "role": "authenticated"}', true);
set local role authenticated;
select is_empty($$select * from storage.objects where bucket_id = 'avatars'$$, 'outsider: sees no avatars');
reset role;

set local role anon;
select throws_ok($$select * from public.rider_contact$$, '42501', null, 'anon: no rider details');
select is_empty($$select * from storage.objects where bucket_id = 'avatars'$$, 'anon: sees no avatars');
reset role;

select * from finish();
rollback;
