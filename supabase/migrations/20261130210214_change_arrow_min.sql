-- 28-day arrow threshold (TODO 12.9, KB §6, [prior]). The arrow shows only when
-- the rounded rating changed by at least this many points; one point on the
-- 20-min scale is about 4% of power, close to effort-to-effort variation. The
-- exact change stays in the tooltip.

insert into public.model_priors (key, model, value, unit, label, status, citation)
values ('ratings.change_arrow_min', 'ratings', '2', 'points', '28-Day Arrow: Minimum Rounded Change',
        'prior', 'Metrics review, 30 November 2026')
on conflict (key) do nothing;
