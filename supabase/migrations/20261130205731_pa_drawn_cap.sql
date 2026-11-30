-- Drawn PA cap (TODO 12.8, KB §8; drawn cap agreed with Kosta, 30 November 2026,
-- 0.4 [prior]). Each Monte Carlo draw multiplies every attribute's cap on total
-- gain by e^(s·z), with one standard normal z per draw; the median caps stay as
-- they were. The fixed cap had collapsed the band for young riders.

insert into public.model_priors (key, model, value, unit, label, status, citation)
values ('cap.log_sd', 'pa', '0.4', 'log-SD', 'Drawn Cap: Spread (Log-SD)', 'prior',
        'Metrics review, 30 November 2026: cap × e^(0.4·z) per draw')
on conflict (key) do nothing;
