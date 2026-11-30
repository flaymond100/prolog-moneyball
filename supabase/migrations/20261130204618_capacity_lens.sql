-- Capacity and current lenses (TODO 12.7, KB §6, §8; lens agreed with Kosta,
-- 30 November 2026, numbers [prior]). Current = the 84-day best: the ratings
-- shown, rider type and CA. Capacity = the best of the last 365 days, each
-- ride's value discounted by 0.5% per full week beyond 84 days: PA and CA in
-- 12 months. power_profile gains capacity_w and capacity_wkg; rider_ratings
-- gains capacity_value and capacity_rating.

-- Priors --------------------------------------------------------------------------

insert into public.model_priors (key, model, value, unit, label, status, citation)
values
  ('capacity.window_days', 'ratings', '365', 'days', 'Capacity: Window', 'prior',
   'Metrics review, 30 November 2026'),
  ('capacity.grace_days', 'ratings', '84', 'days', 'Capacity: Days Before Discounting', 'prior',
   'Metrics review, 30 November 2026'),
  ('capacity.decay_pct_per_week', 'ratings', '0.5', '%/week', 'Capacity: Discount per Week',
   'prior', 'Metrics review, 30 November 2026')
on conflict (key) do nothing;

-- power_profile(p_as_of) with capacity ----------------------------------------------
-- The return type changes, so the view, the staff wrapper and the function are
-- dropped and recreated with every existing column kept. durability_profile
-- calls power_profile by name and keeps working.

drop view public.v_power_profile;
drop function public.staff_power_profile(date);
drop function public.power_profile(date);

create function public.power_profile(p_as_of date)
returns table (
  athlete_id text,
  as_of date,
  attribute public.rating_attribute,
  duration_s integer,
  best_14d_w numeric,
  best_14d_wkg numeric,
  best_42d_w numeric,
  best_42d_wkg numeric,
  best_84d_w numeric,
  best_84d_wkg numeric,
  best_season_w numeric,
  best_season_wkg numeric,
  freshness_pct numeric,
  days_near_best_84d integer,
  confidence public.rating_confidence,
  capacity_w numeric,
  capacity_wkg numeric
)
language sql
stable
set search_path = ''
as $$
  with settings as (
    select p_as_of as as_of,
           (select (value #>> '{}')::date from public.app_settings where key = 'season_start') as season_start,
           (select (value #>> '{}')::int from public.model_priors where key = 'capacity.window_days') as capacity_days,
           (select (value #>> '{}')::int from public.model_priors where key = 'capacity.grace_days') as grace_days,
           (select (value #>> '{}')::numeric from public.model_priors where key = 'capacity.decay_pct_per_week') as decay_pct
  ),
  durations (attribute, duration_s) as (
    values ('p5s'::public.rating_attribute, 5), ('p30s', 30), ('p1m', 60),
           ('p5m', 300), ('p20m', 1200), ('p60m', 3600)
  ),
  weights as (
    select l.athlete_id, l.test_date as date, 1 as source_rank, l.weight_kg
      from public.lab_tests l where l.weight_kg is not null
    union all
    select a.athlete_id, a.date, 2, a.weight_kg
      from public.anthropometrics a where a.weight_kg is not null
    union all
    select w.athlete_id, w.date, 3, w.weight
      from public.wellness w where w.weight is not null
  ),
  rides as (
    select c.athlete_id, c.start_date_local::date as date, c.secs, c.watts, w.weight_kg
      from public.activity_power_curves c
     cross join settings s
      left join lateral (
        select w.weight_kg
          from weights w
         where w.athlete_id = c.athlete_id
         order by abs(w.date - c.start_date_local::date), w.source_rank, w.date
         limit 1
      ) w on true
     where c.start_date_local::date <= s.as_of
       and c.start_date_local::date > least(
             s.as_of - greatest(84, coalesce(s.capacity_days, 0)),
             coalesce(s.season_start, s.as_of) - 1
           )
  ),
  efforts as (
    select r.athlete_id, r.date, d.attribute, d.duration_s,
           r.watts[array_position(r.secs, d.duration_s)] as watts,
           r.watts[array_position(r.secs, d.duration_s)] / r.weight_kg as wkg,
           -- Capacity discount: (1 − k/100) per full week beyond the grace days.
           power(
             1 - s.decay_pct / 100,
             greatest(0, floor((s.as_of - r.date - s.grace_days) / 7.0))
           ) as discount
      from rides r
      join durations d on d.duration_s = any (r.secs)
     cross join settings s
  ),
  bests as (
    select e.athlete_id, e.attribute, e.duration_s,
           max(e.watts) filter (where e.date > s.as_of - 14) as best_14d_w,
           max(e.wkg) filter (where e.date > s.as_of - 14) as best_14d_wkg,
           max(e.watts) filter (where e.date > s.as_of - 42) as best_42d_w,
           max(e.wkg) filter (where e.date > s.as_of - 42) as best_42d_wkg,
           max(e.watts) filter (where e.date > s.as_of - 84) as best_84d_w,
           max(e.wkg) filter (where e.date > s.as_of - 84) as best_84d_wkg,
           max(e.watts) filter (where e.date >= s.season_start) as best_season_w,
           max(e.wkg) filter (where e.date >= s.season_start) as best_season_wkg,
           max(e.watts * e.discount) filter (where e.date > s.as_of - s.capacity_days) as capacity_w,
           max(e.wkg * e.discount) filter (where e.date > s.as_of - s.capacity_days) as capacity_wkg
      from efforts e
     cross join settings s
     group by e.athlete_id, e.attribute, e.duration_s
  ),
  near_best as (
    select b.athlete_id, b.attribute,
           count(distinct e.date) filter (
             where coalesce(e.wkg >= 0.95 * b.best_84d_wkg, e.watts >= 0.95 * b.best_84d_w)
           )::int as days_near_best_84d
      from bests b
      join efforts e on e.athlete_id = b.athlete_id and e.attribute = b.attribute
     cross join settings s
     where e.date > s.as_of - 84
     group by b.athlete_id, b.attribute
  )
  select b.athlete_id,
         s.as_of,
         b.attribute,
         b.duration_s,
         b.best_14d_w, b.best_14d_wkg,
         b.best_42d_w, b.best_42d_wkg,
         b.best_84d_w, b.best_84d_wkg,
         b.best_season_w, b.best_season_wkg,
         100 * b.best_14d_w / nullif(b.best_84d_w, 0) as freshness_pct,
         coalesce(n.days_near_best_84d, 0) as days_near_best_84d,
         case
           when b.best_84d_w is null then null
           when n.days_near_best_84d >= 3 then 'high'
           else 'low'
         end::public.rating_confidence as confidence,
         b.capacity_w,
         b.capacity_wkg
    from bests b
   cross join settings s
    left join near_best n on n.athlete_id = b.athlete_id and n.attribute = b.attribute;
$$;

comment on function public.power_profile(date) is
  'Best power per rider and rated duration over 14 d, 42 d, 84 d and season, plus the discounted 365-day capacity, as of a day; service role only.';

revoke execute on function public.power_profile(date) from public, anon, authenticated;
grant execute on function public.power_profile(date) to service_role;

create function public.staff_power_profile(p_as_of date)
returns table (
  athlete_id text,
  as_of date,
  attribute public.rating_attribute,
  duration_s integer,
  best_14d_w numeric,
  best_14d_wkg numeric,
  best_42d_w numeric,
  best_42d_wkg numeric,
  best_84d_w numeric,
  best_84d_wkg numeric,
  best_season_w numeric,
  best_season_wkg numeric,
  freshness_pct numeric,
  days_near_best_84d integer,
  confidence public.rating_confidence,
  capacity_w numeric,
  capacity_wkg numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.* from public.power_profile(p_as_of) p where (select public.is_staff());
$$;

comment on function public.staff_power_profile(date) is
  'power_profile for staff: W/kg without kg, empty for anyone else.';

revoke execute on function public.staff_power_profile(date) from public, anon;
grant execute on function public.staff_power_profile(date) to authenticated, service_role;

create view public.v_power_profile
with (security_barrier)
as
select p.athlete_id,
       p.as_of,
       p.attribute,
       p.duration_s,
       p.best_14d_w, p.best_14d_wkg,
       p.best_42d_w, p.best_42d_wkg,
       p.best_84d_w, p.best_84d_wkg,
       p.best_season_w, p.best_season_wkg,
       p.freshness_pct,
       p.days_near_best_84d,
       p.confidence,
       p.capacity_w,
       p.capacity_wkg
  from public.staff_power_profile(current_date) p;

comment on view public.v_power_profile is
  'Best power per rider and rated duration over 14 d, 42 d, 84 d and season, with W/kg, freshness, confidence and capacity.';

revoke all on public.v_power_profile from public, anon, authenticated;
grant select on public.v_power_profile to authenticated;

-- rider_ratings: the capacity lens ----------------------------------------------------

alter table public.rider_ratings
  add column capacity_value numeric check (capacity_value > 0),
  add column capacity_rating numeric check (capacity_rating between 1 and 20);

comment on column public.rider_ratings.capacity_value is
  'Capacity lens (KB §6): best of the last 365 days discounted by age, never below the current rated value; equals value for durability and VO2max.';
comment on column public.rider_ratings.capacity_rating is
  'capacity_value rated with the same benchmark; PA and CA in 12 months use it (KB §8).';
