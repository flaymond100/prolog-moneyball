-- Untested durations (TODO 12.4, KB §6, metrics v2): the ratings job fits an
-- OmPD power–duration curve to each rider's 84-day bests. A rated duration
-- whose best is below curve.untested_ratio of the curve is rated on the curve
-- value, at low confidence, and marked modelled.
--
-- value keeps meaning the 84-day best; curve_value is the fitted curve in the
-- same unit (W/kg), filled whenever the rider has a fit. rider_ratings has no
-- column-level grants (it is not one of the kg tables), so staff read the new
-- columns through the existing table grant and RLS policy.

alter table public.rider_ratings
  add column modelled boolean not null default false,
  add column curve_value numeric check (curve_value > 0),
  add constraint rider_ratings_modelled_has_curve check (not modelled or curve_value is not null);

comment on column public.rider_ratings.modelled is
  'Rated on the fitted power–duration curve: no maximal effort at this duration in 84 days (KB §6).';
comment on column public.rider_ratings.curve_value is
  'The fitted OmPD curve at this duration, in the value''s unit; null without a fit.';
