-- CP test detection (TODO 12.12, KB §10; agreed with Kosta, 16 December 2026).
-- The refresh-derived job saves a Critical Power test on its own when a ride is
-- paired with the planned workout "CP Test Day" or has "#cptest" in its name:
-- the efforts are the ride's best 3-min and 12-min power. Each ride is looked at
-- once (power_test_detections), so a test the coach deletes does not come back.

-- Setting -----------------------------------------------------------------------

alter table public.app_settings
  add constraint app_settings_cp_test_detection_valid check (
    key <> 'cp_test_detection' or (
      jsonb_typeof(value) = 'object'
      and jsonb_typeof(value -> 'workout_name') = 'string'
      and length(trim(value ->> 'workout_name')) > 0
      and jsonb_typeof(value -> 'hashtag') = 'string'
      and length(trim(value ->> 'hashtag')) > 1
      and jsonb_typeof(value -> 'durations_s') = 'array'
      and jsonb_array_length(value -> 'durations_s') between 2 and 4
    )
  );

insert into public.app_settings (key, value, label)
values (
  'cp_test_detection',
  '{"workout_name": "CP Test Day", "hashtag": "#cptest", "durations_s": [180, 720]}',
  'CP Test Detection'
)
on conflict (key) do nothing;

-- power_tests.source --------------------------------------------------------------

alter table public.power_tests
  add column source text not null default 'manual' check (source in ('manual', 'auto'));

comment on column public.power_tests.source is
  'manual: entered by the coach; auto: saved by the CP test detection from a ride.';

-- v_power_tests gains source; a function's return type cannot change in place.

drop view public.v_power_tests;
drop function public.staff_power_tests();

create function public.staff_power_tests()
returns table (
  id uuid,
  athlete_id text,
  test_date date,
  method public.power_test_method,
  durations_s integer[],
  watts numeric[],
  wkg numeric[],
  activity_id text,
  notes text,
  source text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.athlete_id, t.test_date, t.method, t.durations_s, t.watts,
         case when m.weight_kg is not null then
           (select array_agg(round(w / m.weight_kg, 2) order by i)
              from unnest(t.watts) with ordinality as e (w, i))
         end,
         t.activity_id, t.notes, t.source, t.created_at
    from public.power_tests t
    left join lateral (
      select b.weight_kg from public.body_mass_as_of(t.test_date) b where b.athlete_id = t.athlete_id
    ) m on true
   where (select public.is_staff());
$$;

comment on function public.staff_power_tests() is
  'Power tests with W/kg per effort for staff; runs as owner so no kg column is exposed.';

revoke execute on function public.staff_power_tests() from public, anon;
grant execute on function public.staff_power_tests() to authenticated, service_role;

create view public.v_power_tests
with (security_barrier)
as
select id, athlete_id, test_date, method, durations_s, watts, wkg, activity_id, notes, source,
       created_at
  from public.staff_power_tests();

comment on view public.v_power_tests is
  'Power tests with W/kg per effort from the body mass on the test day; staff only.';

revoke all on public.v_power_tests from public, anon, authenticated;
grant select on public.v_power_tests to authenticated;

-- power_test_detections -------------------------------------------------------------
-- One row per ride the detection has looked at: saved (with the test it made)
-- or skipped (with the reason). A ride with no power curve yet gets no row, so
-- the next night tries again.

create table public.power_test_detections (
  activity_id text primary key references public.activities (id) on delete cascade,
  athlete_id text not null references public.athletes (id) on delete cascade,
  ride_date date not null,
  trigger text not null check (trigger in ('workout', 'hashtag')),
  outcome text not null check (outcome in ('saved', 'skipped')),
  reason text,
  power_test_id uuid references public.power_tests (id) on delete set null,
  detected_at timestamptz not null default now(),

  constraint power_test_detections_reason check ((outcome = 'skipped') = (reason is not null))
);

comment on table public.power_test_detections is
  'Rides the CP test detection looked at, saved or skipped with a reason (KB §10).';

create index power_test_detections_athlete_date_idx
  on public.power_test_detections (athlete_id, ride_date);

alter table public.power_test_detections enable row level security;

-- Job output: staff read, service role writes (no write policies).
create policy "Staff read power test detections"
  on public.power_test_detections for select to authenticated
  using ((select public.is_staff()));

revoke all on public.power_test_detections from anon;
