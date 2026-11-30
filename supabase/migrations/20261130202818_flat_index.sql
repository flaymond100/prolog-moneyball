-- Flat-ground index for Rouleur/TT (TODO 12.5, KB §6–7, agreed with Kosta,
-- 30 November 2026). Level-ground ability scales with power per kg^0.32
-- (Padilla et al. 1999). In CA and PA, Rouleur/TT's 20 and 60-min shares use
-- the flat-equivalent W/kg, W/kg × (m / m_ref)^(1 − e), rated with the W/kg
-- benchmark points, in place of the squad-relative rating of absolute watts.
-- watts and watts_squad_rating stay for the app's W view.

-- Priors --------------------------------------------------------------------------

insert into public.model_priors (key, model, value, unit, label, status, citation, note)
values
  ('flat.mass_exponent', 'ratings', '0.32', '', 'Flat-Ground Index: Mass Exponent', 'source',
   'Padilla et al. 1999, Med Sci Sports Exerc 31(6):878–885', null),
  ('flat.reference_mass_kg', 'ratings', '60', 'kg', 'Flat-Ground Index: Reference Mass', 'prior',
   'Metrics review, 30 November 2026',
   'To confirm: the benchmark population''s mean body mass')
on conflict (key) do nothing;

update public.model_priors
   set label = 'Rouleur/TT Bonus: Minimum Squad Percentile of Flat-Equivalent 20-Min W/kg',
       note = 'Ranks flat-equivalent 20-min W/kg instead of absolute watts (metrics review, 30 November 2026)'
 where key = 'type.bonus.rouleur_tt_abs20_percentile_min';

-- rider_ratings: flat-equivalent W/kg and its rating, 20 and 60 min only ------------

alter table public.rider_ratings
  add column flat_wkg numeric check (flat_wkg > 0),
  add column flat_rating numeric check (flat_rating between 1 and 20),
  add constraint rider_ratings_flat_only_20_60_min check (
    attribute in ('p20m', 'p60m') or (flat_wkg is null and flat_rating is null)
  );

comment on column public.rider_ratings.flat_wkg is
  'Flat-equivalent W/kg: the rated W/kg × (m / m_ref)^(1 − e) (KB §6); 20 and 60 min only.';
comment on column public.rider_ratings.flat_rating is
  'flat_wkg rated with the W/kg benchmark points; Rouleur/TT''s CA share (KB §7).';

-- ca_weights: the flag now means the flat-ground index ------------------------------

alter table public.ca_weights rename column absolute_watts to flat_index;

comment on column public.ca_weights.flat_index is
  'The type rates this attribute on the flat-ground index (flat_rating), not W/kg: Rouleur/TT 20 and 60 min (KB §6–7).';

-- seed_model_reference(): the same idempotent seed with the renamed column ---------
-- Only missing rows are inserted, so re-running it never overwrites an edit.

create or replace function public.seed_model_reference()
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Benchmark set v1 (KB §6).
  insert into public.benchmark_sets (id, name, version, description, is_active)
  values (
    'female-pro-coggan-v1',
    'Female Pro + Coggan Provisional',
    1,
    'Female pro record power profile (Mateo-March 2022) where published; Coggan-based provisional anchors elsewhere.',
    true
  )
  on conflict (id) do nothing;

  insert into public.benchmark_points
    (set_id, attribute, method, unit, mean, sd, anchor_values, anchor_ratings, status, citation)
  values
    ('female-pro-coggan-v1', 'p5s', 'z_score', 'W/kg', 15.3, 1.8, null, null, 'source',
      'Mateo-March et al. 2022, IJSPP 17(5):682–686'),
    ('female-pro-coggan-v1', 'p30s', 'z_score', 'W/kg', 10.3, 1.1, null, null, 'prior',
      'Provisional: log-interpolated between 5 s and 60 s'),
    ('female-pro-coggan-v1', 'p1m', 'z_score', 'W/kg', 8.4, 0.8, null, null, 'source',
      'Mateo-March et al. 2022, IJSPP 17(5):682–686'),
    ('female-pro-coggan-v1', 'p5m', 'anchors', 'W/kg', null, null, '{4.65,5.20,5.80}', '{9,12,15}', 'prior',
      'Provisional: Coggan Very good / Excellent / Exceptional band mids'),
    ('female-pro-coggan-v1', 'p20m', 'anchors', 'W/kg', null, null, '{4.11,4.63,5.11}', '{9,12,15}', 'prior',
      'Provisional: Coggan FTP band mids ÷ 0.95'),
    ('female-pro-coggan-v1', 'p60m', 'z_score', 'W/kg', 4.2, 0.4, null, null, 'source',
      'Mateo-March et al. 2022, IJSPP 17(5):682–686'),
    ('female-pro-coggan-v1', 'durability', 'anchors', '%', null, null, '{85,90,95,100}', '{9,12,15,18}', 'prior',
      'Coach prior (KB §6)'),
    ('female-pro-coggan-v1', 'vo2max', 'anchors', 'mL/kg/min', null, null, '{50,57,63,70}', '{9,12,15,18}', 'prior',
      'Coach prior (KB §6)')
  on conflict (set_id, attribute) do nothing;

  -- CA weights (KB §7). Rouleur/TT 20 and 60 min use the flat-ground index (KB §6).
  insert into public.ca_weights (rider_type, attribute, weight, flat_index)
  select t.rider_type::public.rider_type, w.attribute::public.rating_attribute, w.weight,
         t.rider_type = 'rouleur_tt' and w.attribute in ('p20m', 'p60m')
    from (values
      ('sprinter', 1), ('puncheur', 2), ('climber', 3), ('rouleur_tt', 4), ('all_rounder', 5)
    ) as t (rider_type, col)
    cross join lateral (values
      ('p5s',        (array[25, 10,  0,  5,  8])[t.col]),
      ('p30s',       (array[15, 10,  5,  5,  8])[t.col]),
      ('p1m',        (array[15, 20,  5,  5, 12])[t.col]),
      ('p5m',        (array[ 5, 20, 20, 10, 15])[t.col]),
      ('p20m',       (array[ 5,  5, 25, 25, 15])[t.col]),
      ('p60m',       (array[ 5,  5, 15, 20, 12])[t.col]),
      ('durability', (array[25, 25, 25, 25, 25])[t.col]),
      ('vo2max',     (array[ 5,  5,  5,  5,  5])[t.col])
    ) as w (attribute, weight)
  on conflict (rider_type, attribute) do nothing;

  -- Model priors.
  insert into public.model_priors (key, model, value, unit, label, status, citation)
  values
    -- Rider type classification (KB §7). Prototype order: 5 s, 30 s, 1 min, 5 min, 20 min, 60 min.
    ('type.prototype.sprinter', 'rider_type', '[3, 2, 1, -1, -2, -3]', 'rating', 'Shape Prototype: Sprinter', 'prior', 'Coach prior (KB §7)'),
    ('type.prototype.puncheur', 'rider_type', '[0, 1, 2, 1, -1, -2]', 'rating', 'Shape Prototype: Puncheur', 'prior', 'Coach prior (KB §7)'),
    ('type.prototype.climber', 'rider_type', '[-3, -2, -1, 1, 2.5, 2]', 'rating', 'Shape Prototype: Climber', 'prior', 'Coach prior (KB §7)'),
    ('type.prototype.rouleur_tt', 'rider_type', '[-1, -1, -1, 0, 1.5, 2]', 'rating', 'Shape Prototype: Rouleur/TT', 'prior', 'Coach prior (KB §7)'),
    ('type.prototype.all_rounder', 'rider_type', '[0, 0, 0, 0, 0, 0]', 'rating', 'Shape Prototype: All-Rounder', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.sprinter_vlamax_min', 'rider_type', '0.6', 'mmol/L/s', 'Sprinter Bonus: Minimum VLamax', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.sprinter', 'rider_type', '0.5', 'score', 'Sprinter Bonus', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.climber_mass_max', 'rider_type', '55', 'kg', 'Climber Bonus: Maximum Body Mass', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.climber', 'rider_type', '0.5', 'score', 'Climber Bonus', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.rouleur_tt_abs20_percentile_min', 'rider_type', '60', 'percentile', 'Rouleur/TT Bonus: Minimum Squad Percentile of Flat-Equivalent 20-Min W/kg', 'prior', 'Coach prior (KB §7)'),
    ('type.bonus.rouleur_tt', 'rider_type', '0.5', 'score', 'Rouleur/TT Bonus', 'prior', 'Coach prior (KB §7)'),
    ('type.softmax_tau', 'rider_type', '4', '', 'Softmax Temperature (τ)', 'prior', 'Coach prior (KB §7)'),

    -- PA (KB §8, v1 agreed with Kosta).
    ('peak_age.sprinter', 'pa', '28.7', 'years', 'Peak Age: Sprinter', 'source', 'Published value (KB §8)'),
    ('peak_age.all_rounder', 'pa', '27.0', 'years', 'Peak Age: All-Rounder', 'source', 'Published value (KB §8)'),
    ('peak_age.climber', 'pa', '27.0', 'years', 'Peak Age: Climber', 'prior', 'Coach prior (KB §8)'),
    ('peak_age.puncheur', 'pa', '27.5', 'years', 'Peak Age: Puncheur', 'prior', 'Coach prior (KB §8)'),
    ('peak_age.rouleur_tt', 'pa', '28.5', 'years', 'Peak Age: Rouleur/TT', 'prior', 'Coach prior (KB §8)'),
    ('peak_age.noise_sd', 'pa', '1.5', 'years', 'Peak Age Noise (SD)', 'prior', 'Coach prior (KB §8): normal, per draw'),
    ('gain.g0_median', 'pa', '0.10', 'fraction', 'Annual Gain g0 (Median)', 'prior', 'Coach prior (KB §8)'),
    ('gain.g0_sigma_factor', 'pa', '1.5', '×', 'g0 Lognormal Spread (×)', 'prior', 'Coach prior (KB §8): lognormal σ = ln 1.5'),
    ('gain.decay', 'pa', '0.35', 'per training year', 'Gain Decay per Training Year', 'prior', 'Coach prior (KB §8): g(t) = g0 · e^(−0.35·t)'),
    ('multiplier.p5s', 'pa', '0.3', '×', 'Duration Multiplier: 5 s', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.p30s', 'pa', '0.5', '×', 'Duration Multiplier: 30 s', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.p1m', 'pa', '0.7', '×', 'Duration Multiplier: 1 min', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.p5m', 'pa', '1.0', '×', 'Duration Multiplier: 5 min', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.p20m', 'pa', '1.0', '×', 'Duration Multiplier: 20 min', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.p60m', 'pa', '1.1', '×', 'Duration Multiplier: 60 min', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.post_fatigue', 'pa', '1.3', '×', 'Duration Multiplier: Post-Fatigue Power', 'prior', 'Coach prior (KB §8)'),
    ('multiplier.vo2max', 'pa', '0.8', '×', 'Duration Multiplier: VO2max', 'prior', 'Coach prior (KB §8)'),
    ('taper.full_years_before_peak', 'pa', '3', 'years', 'Age Taper: Full Gain Until Peak Minus', 'prior', 'Coach prior (KB §8): factor 1.0 up to peak − 3'),
    ('taper.factor_at_peak', 'pa', '0.3', '×', 'Age Taper: Factor at Peak', 'prior', 'Coach prior (KB §8): linear from 1.0 to 0.3 at peak'),
    ('taper.zero_years_after_peak', 'pa', '2', 'years', 'Age Taper: Zero Gain From Peak Plus', 'prior', 'Coach prior (KB §8): linear to 0 at peak + 2'),
    ('taper.decline_from_age', 'pa', '31', 'years', 'Age Taper: Decline From Age', 'prior', 'Coach prior (KB §8): 0 until 31'),
    ('taper.decline_pct_per_year', 'pa', '0.75', '%', 'Age Taper: Decline per Year', 'prior', 'Coach prior (KB §8): −0.75% per year from 31'),
    ('cap.p5m_p60m', 'pa', '20', '%', 'Gain Cap: 5–60 min and Post-Fatigue Power', 'prior', 'Coach prior (KB §8)'),
    ('cap.p30s_p1m', 'pa', '12', '%', 'Gain Cap: 30 s and 1 min', 'prior', 'Coach prior (KB §8)'),
    ('cap.p5s', 'pa', '8', '%', 'Gain Cap: 5 s', 'prior', 'Coach prior (KB §8)'),
    ('cap.vo2max', 'pa', '10', '%', 'Gain Cap: VO2max', 'prior', 'Coach prior (KB §8)'),
    ('cap.durability_retained_max', 'pa', '100', '%', 'Cap: Durability Retained', 'prior', 'Coach prior (KB §8): retained % never above 100%'),
    ('modifier.vo2max_rating_gap', 'pa', '2', 'rating', 'Modifier: Lab VO2max Rating Above 5-Min Rating By', 'prior', 'Coach prior (KB §8)'),
    ('modifier.vo2max_bonus', 'pa', '0.5', 'rating', 'Modifier: Lab VO2max Bonus', 'prior', 'Coach prior (KB §8)'),
    ('modifier.young_training_age_below', 'pa', '3', 'years', 'Modifier: Training Age Below', 'prior', 'Coach prior (KB §8)'),
    ('modifier.young_ca_min', 'pa', '13', 'rating', 'Modifier: Minimum CA', 'prior', 'Coach prior (KB §8)'),
    ('modifier.young_bonus', 'pa', '0.5', 'rating', 'Modifier: Young High-CA Bonus', 'prior', 'Coach prior (KB §8)'),
    ('pa.draws', 'pa', '1000', 'draws', 'Monte Carlo Draws', 'prior', 'Coach prior (KB §8)'),
    ('recalibration.shrinkage_n', 'pa', '20', 'rider-seasons', 'Recalibration Shrinkage Constant', 'prior', 'Coach prior (KB §8): weight n ÷ (n + 20)'),

    -- Readiness traffic light (KB §9).
    ('readiness.ln_rmssd_band_sd', 'readiness', '0.5', 'SD', 'ln rMSSD Band (± SD)', 'prior', 'Coach prior (KB §9)'),
    ('readiness.resting_hr_rise_max', 'readiness', '5', 'bpm', 'Resting HR Band (+ bpm)', 'prior', 'Coach prior (KB §9)'),
    ('readiness.wellness_band_sd', 'readiness', '1', 'SD', 'Wellness Composite Band (− SD)', 'prior', 'Coach prior (KB §9)'),
    ('readiness.sleep_min_hours', 'readiness', '6.5', 'h', 'Minimum Sleep', 'prior', 'Coach prior (KB §9)'),
    ('readiness.red_min_markers', 'readiness', '2', 'markers', 'Red: Minimum Markers Out', 'prior', 'Coach prior (KB §9)'),
    ('readiness.red_min_days', 'readiness', '2', 'days', 'Red: Minimum Consecutive Days', 'prior', 'Coach prior (KB §9)'),
    ('readiness.min_hrv_readings_7d', 'readiness', '3', 'readings', 'Minimum HRV Readings in 7 Days', 'prior', 'Coach prior (KB §9)')
  on conflict (key) do nothing;
end;
$$;
