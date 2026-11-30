-- 60-day CP and FTP estimates from training data (TODO 12.2, KB §10, metrics v2).
--
-- The nightly refresh fits CP and W′ to the best power at 2–20 min over the
-- last 60 days (packages/metrics estimateCp60) and stores one row per rider and
-- day in rider_cp_estimates. ride_power_points feeds it; v_cp_estimates adds
-- W/kg for staff without exposing kg (CLAUDE.md, KB §11). Show and track only:
-- the estimate does not enter ratings, rider type, CA or PA.

-- Priors -------------------------------------------------------------------------

alter table public.model_priors drop constraint model_priors_model_check;
alter table public.model_priors add constraint model_priors_model_check
  check (model in ('rider_type', 'pa', 'readiness', 'power_test', 'cp_model', 'curve', 'ratings'));

insert into public.model_priors (key, model, value, unit, label, status, citation)
values
  ('cp60.window_days', 'cp_model', '60', 'days', 'CP Estimate: Window', 'prior',
   'Metrics review, 30 November 2026 (agreed with Kosta)'),
  ('cp60.durations_s', 'cp_model', '[120, 180, 240, 300, 420, 600, 720, 900, 1200]', 's',
   'CP Estimate: Fit Durations', 'prior', 'Metrics review, 30 November 2026'),
  ('cp60.short_max_s', 'cp_model', '300', 's', 'CP Estimate: Short Effort At Most', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.long_min_s', 'cp_model', '600', 's', 'CP Estimate: Long Effort At Least', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.min_activities', 'cp_model', '2', 'activities', 'CP Estimate: Distinct Activities', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.cp_wkg_min', 'cp_model', '2.0', 'W/kg', 'CP Estimate: Lowest Plausible CP', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.cp_wkg_max', 'cp_model', '6.0', 'W/kg', 'CP Estimate: Highest Plausible CP', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.wprime_jkg_min', 'cp_model', '80', 'J/kg', 'CP Estimate: Lowest Plausible W′', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.wprime_jkg_max', 'cp_model', '450', 'J/kg', 'CP Estimate: Highest Plausible W′', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.jump_review_pct', 'cp_model', '8', '%', 'CP Estimate: Jump Needing Review', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.jump_review_days', 'cp_model', '14', 'days', 'CP Estimate: Jump Review Window', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.fallback_decay_pct_per_week', 'cp_model', '0.5', '%/week', 'CP Estimate: Fallback Decay',
   'prior', 'Metrics review, 30 November 2026'),
  ('cp60.stale_after_weeks', 'cp_model', '6', 'weeks', 'CP Estimate: Stale After', 'prior',
   'Metrics review, 30 November 2026'),
  ('cp60.maximal_wbal_fraction', 'cp_model', '0.9', '× W′', 'CP Estimate: Maximal W′bal Depletion',
   'prior', 'Metrics review, 30 November 2026'),
  ('curve.tcp_max_s', 'curve', '1800', 's', 'Power Curve: TCPmax', 'source',
   'Puchowicz, Baker & Clarke 2020, J Sports Sci 38(7):801–813 (OmPD)'),
  ('curve.expectile_tau', 'curve', '0.9', 'τ', 'Power Curve: Expectile', 'prior',
   'Metrics review, 30 November 2026'),
  ('curve.grid_s', 'curve',
   '[1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 720, 900, 1200, 1800, 2400, 3600]',
   's', 'Power Curve: Fit Durations', 'prior', 'Metrics review, 30 November 2026'),
  ('curve.untested_ratio', 'curve', '0.92', '× curve', 'Power Curve: Untested Below', 'prior',
   'Metrics review, 30 November 2026')
on conflict (key) do nothing;

-- intervals.icu's own rolling CP, W′ and W′bal depletion per activity ------------
-- Generated from raw like the other activity columns. A new column on
-- activities needs its own column grant (CLAUDE.md).

alter table public.activities
  add column icu_rolling_cp numeric generated always as ((raw->>'icu_rolling_cp')::numeric) stored,
  add column icu_rolling_w_prime numeric
    generated always as ((raw->>'icu_rolling_w_prime')::numeric) stored,
  add column icu_max_wbal_depletion numeric
    generated always as ((raw->>'icu_max_wbal_depletion')::numeric) stored;

grant select (icu_rolling_cp, icu_rolling_w_prime, icu_max_wbal_depletion)
  on public.activities to anon, authenticated;

-- ride_power_points(p_from, p_to, p_secs) ----------------------------------------
-- One row per ride and requested duration found in its power curve (exact
-- match), with the flags the estimate needs to call an effort maximal. Service
-- role only, like power_profile.

create function public.ride_power_points(p_from date, p_to date, p_secs integer[])
returns table (
  athlete_id text,
  activity_id text,
  ride_date date,
  race boolean,
  trainer boolean,
  duration_s integer,
  watts numeric,
  maximal_wbal boolean
)
language sql
stable
set search_path = ''
as $$
  select c.athlete_id,
         c.activity_id,
         c.start_date_local::date,
         coalesce(a.race, false),
         coalesce(a.trainer, false),
         d.secs,
         c.watts[array_position(c.secs, d.secs)],
         coalesce(
           a.icu_max_wbal_depletion >= (
             select (p.value #>> '{}')::numeric
               from public.model_priors p
              where p.key = 'cp60.maximal_wbal_fraction'
           ) * a.icu_rolling_w_prime,
           false
         )
    from public.activity_power_curves c
    left join public.activities a on a.id = c.activity_id
   cross join unnest(p_secs) as d (secs)
   where c.start_date_local::date between p_from and p_to
     and array_position(c.secs, d.secs) is not null
     and c.watts[array_position(c.secs, d.secs)] > 0;
$$;

comment on function public.ride_power_points(date, date, integer[]) is
  'Best power per ride at the requested durations, with race and W′bal flags; service role only.';

revoke execute on function public.ride_power_points(date, date, integer[])
  from public, anon, authenticated;
grant execute on function public.ride_power_points(date, date, integer[]) to service_role;

-- rider_cp_estimates ----------------------------------------------------------------

create type public.cp_estimate_status as enum ('ok', 'needs_review', 'fallback', 'stale', 'none');
create type public.cp_estimate_confidence as enum ('high', 'medium', 'low');

create table public.rider_cp_estimates (
  athlete_id text not null references public.athletes (id) on delete cascade,
  as_of date not null,
  status public.cp_estimate_status not null,
  -- Null only with status none.
  confidence public.cp_estimate_confidence,
  cp_w numeric check (cp_w > 0),
  w_prime_j numeric check (w_prime_j > 0),
  ftp_w numeric check (ftp_w > 0),
  -- Fitted Pmax from the power–duration curve, written by the ratings job (TODO 12.4).
  pmax_w numeric check (pmax_w > 0),
  -- The points that set the line: activity id, date, duration and watts.
  efforts jsonb not null default '[]' check (jsonb_typeof(efforts) = 'array'),
  -- Failed gates and notes in plain words, for the app.
  reasons text[] not null default '{}',
  window_days integer not null check (window_days > 0),
  model_version text not null,
  computed_at timestamptz not null default now(),

  primary key (athlete_id, as_of),
  constraint rider_cp_estimates_values check (
    (status = 'none') = (cp_w is null)
    and (cp_w is null) = (w_prime_j is null)
    and (cp_w is null) = (ftp_w is null)
    and (status = 'none') = (confidence is null)
  )
);

comment on table public.rider_cp_estimates is
  '60-day CP, W′ and FTP estimate per rider and day from training data; show and track only (KB §10).';

alter table public.rider_cp_estimates enable row level security;

-- Model output: staff read, service role writes (no write policies).
create policy "Staff read CP estimates"
  on public.rider_cp_estimates for select to authenticated
  using ((select public.is_staff()));

revoke all on public.rider_cp_estimates from anon;

-- v_cp_estimates -----------------------------------------------------------------
-- Each estimate with CP, FTP and W′ per kg from the body mass on or before its
-- day (body_mass_as_of: newest day, lab before anthropometrics before
-- wellness). As for v_power_tests, the view reads a wrapper that runs with its
-- owner's rights and carries the staff check; no kg leaves it.

create function public.staff_cp_estimates()
returns table (
  athlete_id text,
  as_of date,
  status public.cp_estimate_status,
  confidence public.cp_estimate_confidence,
  cp_w numeric,
  w_prime_j numeric,
  ftp_w numeric,
  pmax_w numeric,
  cp_wkg numeric,
  ftp_wkg numeric,
  w_prime_jkg numeric,
  efforts jsonb,
  reasons text[],
  window_days integer,
  model_version text,
  computed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.athlete_id, e.as_of, e.status, e.confidence,
         round(e.cp_w, 1), round(e.w_prime_j), round(e.ftp_w, 1), round(e.pmax_w),
         round(e.cp_w / m.weight_kg, 2),
         round(e.ftp_w / m.weight_kg, 2),
         round(e.w_prime_j / m.weight_kg),
         e.efforts, e.reasons, e.window_days, e.model_version, e.computed_at
    from public.rider_cp_estimates e
    left join lateral (
      select b.weight_kg from public.body_mass_as_of(e.as_of) b where b.athlete_id = e.athlete_id
    ) m on true
   where (select public.is_staff());
$$;

comment on function public.staff_cp_estimates() is
  'CP estimates with W/kg for staff; runs as owner so no kg column is exposed.';

revoke execute on function public.staff_cp_estimates() from public, anon;
grant execute on function public.staff_cp_estimates() to authenticated, service_role;

create view public.v_cp_estimates
with (security_barrier)
as
select athlete_id, as_of, status, confidence, cp_w, w_prime_j, ftp_w, pmax_w,
       cp_wkg, ftp_wkg, w_prime_jkg, efforts, reasons, window_days, model_version, computed_at
  from public.staff_cp_estimates();

comment on view public.v_cp_estimates is
  '60-day CP and FTP estimates with W/kg from the body mass on the day; staff only.';

revoke all on public.v_cp_estimates from public, anon, authenticated;
grant select on public.v_cp_estimates to authenticated;
