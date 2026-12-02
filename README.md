# PROLOG Moneyball

Rider evaluation and comparison dashboard for PROLOG Cycling Team, in the style of a Football Manager scouting tool. Staff use it to see each rider's profile, compare riders, track form and readiness, and follow development (Current and Potential Ability).

- **Front end:** Vite + React + TypeScript single-page app, hosted on GitHub Pages
- **Back end:** Supabase (Postgres, Edge Functions, pg_cron), with training data synced nightly from intervals.icu

## Documentation

| Document                                   | For                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| [Metrics](docs/metrics/README.md)          | what every number means, how to read it, worked examples and the formulas         |
| [Knowledge base](docs/knowledge-base.md)   | the source of truth for domain rules, formulas, priors, data sources and privacy  |
| [Runbook](docs/runbook.md)                 | operating the live system: go-live, riders, backfills, failed nights, staff, demo |
| [intervals.icu API](docs/intervals-api.md) | the API endpoints confirmed against the live service                              |
| [Implementation TODO](docs/TODO.md)        | work tracking, phase by phase                                                     |
| [CLAUDE.md](CLAUDE.md)                     | conventions for contributors and coding agents                                    |

## Licence

Proprietary — see [LICENSE](LICENSE).
