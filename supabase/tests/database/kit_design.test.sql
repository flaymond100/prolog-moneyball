-- Kit design pictures (TODO 15.4, KB §5): the kit-design bucket and its policy.
begin;
truncate public.athletes cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
-- The Storage API sets this before deleting; set it here so the policies,
-- not storage's own guard, decide.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'kit-design';
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'analyst@test.local'),
  ('00000000-0000-0000-0000-000000000005', 'outsider@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local');
insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'), ('00000000-0000-0000-0000-000000000002', 'analyst');
insert into public.athletes (id, name) values ('i1', 'Rider One');
insert into public.rider_accounts (user_id, athlete_id) values ('00000000-0000-0000-0000-000000000006', 'i1');
insert into storage.objects (bucket_id, name) values ('kit-design', '1-jersey.webp');

create function public.test_as(p_user integer) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-00000000000%s", "role": "authenticated"}', p_user), true);
$$;
create function public.test_seen() returns integer language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'kit-design';
$$;

select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'kit-design'$$,
  $$values (false, 2097152::bigint, array['image/jpeg', 'image/png', 'image/webp'])$$,
  'kit-design: private, 2 MB, images only');

select public.test_as(6);
set local role authenticated;
select is(public.test_seen(), 1, 'rider: sees the design');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('kit-design', '2-mine.webp')$$,
  '42501', null, 'rider: cannot add a picture');
update storage.objects set name = 'moved.webp' where bucket_id = 'kit-design';
delete from storage.objects where bucket_id = 'kit-design';
select is((select name from storage.objects where bucket_id = 'kit-design'), '1-jersey.webp',
  'rider: cannot rename or delete one');

select public.test_as(1);
select is(public.test_seen(), 1, 'coach: sees the design');
select public.test_as(2);
select is(public.test_seen(), 0, 'analyst: does not');
select public.test_as(5);
select is(public.test_seen(), 0, 'signed in, neither staff nor rider: does not');
reset role;

set local role anon;
select is(public.test_seen(), 0, 'signed out: does not');
reset role;
select is(public.test_seen(), 1, 'the picture is still there');

select * from finish();
rollback;
