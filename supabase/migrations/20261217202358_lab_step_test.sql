-- Lab step tests (KB §10, agreed with Kosta, 17 December 2026): a graded
-- step test in a lab with gas exchange and, usually, blood lactate (e.g.
-- SCYENCE). It adds the lactate thresholds, MAP and heart rates to lab_tests.

-- Before the modelled field test, so on one day a measured test still wins
-- the "latest VO2max" tie-break (ordered by method) in the ratings job.
alter type public.lab_test_method add value 'lab_step_test' before 'inscyd_ppd_field';

alter table public.lab_tests
  add column lactate_measured boolean,
  add column lt1_w numeric check (public.assert_in_range(lt1_w, 50, 450, 'LT1 (W)')),
  add column lt1_hr numeric check (public.assert_in_range(lt1_hr, 100, 220, 'LT1 heart rate (bpm)')),
  add column lt2_w numeric check (public.assert_in_range(lt2_w, 50, 450, 'LT2 (W)')),
  add column lt2_hr numeric check (public.assert_in_range(lt2_hr, 100, 220, 'LT2 heart rate (bpm)')),
  add column map_w numeric check (public.assert_in_range(map_w, 100, 600, 'MAP (W)')),
  add column hr_max numeric check (public.assert_in_range(hr_max, 100, 220, 'Max heart rate (bpm)'));

comment on column public.lab_tests.lactate_measured is
  'Whether blood lactate was measured; null when not recorded (tests entered before 17 December 2026).';
comment on column public.lab_tests.map_w is
  'Maximal aerobic power: the highest power of the step test, prorated for an unfinished step.';

-- lab_tests has column-level grants (TODO 2.10): none of these is a body
-- measurement, so client roles may read them.
grant select (lactate_measured, lt1_w, lt1_hr, lt2_w, lt2_hr, map_w, hr_max)
  on public.lab_tests to anon, authenticated;
