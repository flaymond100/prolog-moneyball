# PROLOG Moneyball – Runbook

Operating notes for staff and agents (TODO 10.4). Project: Supabase "Team Dashboard", ref `pweoamcptqpfelpcyxyp`, region `eu-central-1`. Commands run from the repo root with the Supabase CLI linked to that project.

## 1. Go-Live: Start Collecting Data

Goal of the MVP's first step: the nightly sync runs on the live project and stores every rider's workouts and training load. Nothing here needs the dashboard to be deployed.

**Before you start:** the wellness-scope PR (#41, training load only) and the cron-schedule PR (#42, TODO 3.6) are merged.

1. **Restore the project** (Kosta). Supabase dashboard → the project → **Restore project**. Wait until `supabase projects list` shows it as `ACTIVE_HEALTHY`.
2. **Push the pending migrations.**
   ```bash
   supabase db push --remote --dry-run   # lists what will be applied
   supabase db push --remote   # CLI 3: without --remote it pushes to the local stack
   supabase migration list --remote   # local and remote columns match
   ```
3. **Check the function secrets** (set on 20 October 2026). `supabase secrets list` must show `INTERVALS_API_KEY` and `CRON_SECRET`. Vault must hold `project_url` and `cron_secret` (SQL editor: `select name from vault.secrets;`).
4. **Deploy the functions.** `verify_jwt = false` for all of them comes from `supabase/config.toml`.
   ```bash
   supabase functions deploy sync-nightly
   supabase functions deploy backfill
   supabase functions deploy refresh-derived
   supabase functions deploy compute-ratings
   supabase functions deploy compute-ca
   ```
5. **Smoke test.** A call without the secret must be refused:
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" -X POST https://pweoamcptqpfelpcyxyp.supabase.co/functions/v1/sync-nightly   # 401
   ```
   Then run the scheduled job once by hand (SQL editor), exactly as pg_cron will at 02:30 UTC:
   ```sql
   do $$ begin execute (select command from cron.job where jobname = 'sync-nightly'); end $$;
   -- a few seconds later:
   select status_code, error_msg from net._http_response order by id desc limit 1;   -- 200
   select * from public.v_sync_last_run;                                              -- succeeded
   ```
6. **Check that no secret is stored in cron (TODO 3.1 AC).** `select jobname, schedule, command from cron.job;` The command reads `vault.decrypted_secrets`; no key or token appears.
7. **Your staff account** (Kosta, a data edit). Dashboard → Authentication → Users → **Add user** with your email. Then in the SQL editor:
   ```sql
   insert into public.staff (user_id, role, display_name)
   select id, 'coach', 'Kosta' from auth.users where email = '<your email>';
   ```
8. **The next morning (TODO 3.6 AC).**
   ```sql
   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
   select * from public.v_sync_last_run;
   select * from public.v_sync_health;
   ```
9. **Backfill history** once riders are connected (section 3).

Sign-in URLs for the dashboard (Site URL `https://app.prolog-cycling.com/`, plus the redirect URLs in `supabase/config.toml`) are set in **Authentication → URL Configuration**. Do not use `supabase config push` for this: it would also push the local `site_url`.

### Dashboard hosting (TODO 10.1, 10.2)

The dashboard is served by GitHub Pages at `https://app.prolog-cycling.com/`; the landing site keeps `prolog-cycling.com` in its own repo (`prolog-cycling`). No extra domain is needed. `.github/workflows/pages.yml` builds `apps/web` with `VITE_BASE_PATH=/` and deploys on every push to `main` that touches the app. One-time setup:

1. **DNS** (at the registrar of `prolog-cycling.com`): add `CNAME` record `app` → `flaymond100.github.io.` Leave the apex records of the landing site alone.
2. **Repo secrets:** `VITE_SUPABASE_URL` (`https://pweoamcptqpfelpcyxyp.supabase.co`) and `VITE_SUPABASE_PUBLISHABLE_KEY` (the `sb_publishable_…` key from the dashboard, **never** the secret or service role key). The workflow refuses to build without them or with any other key type.
3. **Pages:** repo Settings → Pages → Source **GitHub Actions**; Custom domain `app.prolog-cycling.com`; tick **Enforce HTTPS** once the certificate is issued (minutes to an hour after DNS resolves). Optionally verify `prolog-cycling.com` under account Settings → Pages so no one else can claim a subdomain.
4. **Supabase Auth** (dashboard → Authentication → URL Configuration): Site URL `https://app.prolog-cycling.com/`; add it to the redirect URLs. The magic link returns to `window.location.origin` + base, so a missing entry sends staff to the Site URL instead.
5. Run the workflow (Actions → Pages → Run workflow), open the site and sign in.

## 2. Add a Rider

Send the rider the guide in section 7, then:

1. Wait until the rider appears in your intervals.icu coach view. The next nightly sync adds them to `athletes` by itself.
2. Check their first activities are not Strava-only: `select source, count(*) from public.activities where athlete_id = '<id>' group by source;` Strava-sourced rides are skipped by design (KB §4).
3. Create their `rider_profiles` row (date of birth, training age, background, contract end) in Settings, or ask the agent.
4. Backfill their history (section 3) with their `athlete_id`.

### Remove an athlete who is not on the team

The sync stores every athlete the coach account follows in intervals.icu, including staff and test accounts. To remove one for good, add their intervals.icu id to the exclusion list, then delete them (this cascades to all their data):

```sql
update public.app_settings
   set value = value || '["<id>"]'::jsonb
 where key = 'sync_excluded_athletes';
delete from public.athletes where id = '<id>';
delete from public.edit_history where athlete_id = '<id>';
```

The last line clears the audit trail of their lab tests, body mass and power tests. Never put the ids in a migration: the repo is public.

## 3. Run a Backfill

The `backfill` function syncs activities, wellness and each ride's power curve for a date range in 30-day chunks. Each call stops within its call and time budget and returns `next`; the script keeps calling until the range is done. It keeps 500 calls a day free for the nightly sync and stops when the day's budget (5,000) is spent; run the printed command again the next day.

```bash
FUNCTIONS_URL=https://pweoamcptqpfelpcyxyp.supabase.co/functions/v1 \
CRON_SECRET=<the CRON_SECRET value> \
node --experimental-strip-types supabase/functions/scripts/backfill.ts 2025-11-01 2026-11-02 [athlete_id]
```

Re-running a range is safe: unchanged activities are skipped and every write is an upsert.

## 4. Recover a Failed Night

1. The app shows a banner when the last run failed or stalled. Details: `select * from public.v_sync_last_run;` (the `errors` column names the rider and step).
2. Check the job itself: `select status, return_message from cron.job_run_details order by start_time desc limit 3;`
3. Check the function logs in the dashboard (Edge Functions → `sync-nightly` → Logs).
4. Fix the cause, then run the job once by hand (section 1, step 5). For several missed nights, run a backfill over those days.

A run that stays `running` for over an hour shows as `stalled`: the function was stopped at its time limit before it could close the run.

## 5. Rotate the intervals.icu Key

1. intervals.icu → Settings → Developer Settings → generate a new API key.
2. `supabase secrets set INTERVALS_API_KEY=<new key>` (functions pick it up on the next call).
3. Update your local `supabase/functions/.env` if you use it.
4. Run the job once by hand (section 1, step 5) to confirm.

## 6. Keep the Free-Tier Project Awake

Free projects pause after about seven days with too little database activity. The nightly sync writes every night, which should count; open the dashboard at least once a week as a backstop. Supabase emails the owner about a week before pausing. If it pauses, restore it from the dashboard; data and settings are kept, and a backfill fills the missed nights.

## 7. Guide for Riders: Connect Your Training Data

Send this to each rider.

> We use intervals.icu to collect your training data for the team dashboard. It takes about ten minutes.
>
> 1. Create a free account at intervals.icu.
> 2. Connect your device account **directly**: Garmin Connect, Wahoo or Hammerhead, under Connections in your intervals.icu settings. Do **not** rely on Strava for this: activities that come in through Strava cannot be analysed.
> 3. When intervals.icu offers to import your past activities, accept it.
> 4. Add Kosta as your coach in the coach section of your intervals.icu settings, using the details the team sends you.
> 5. Keep your weight up to date (a connected scale or by hand): your power is compared in watts per kilogram.
>
> What the team collects for now: your workouts (power, heart rate, duration, load) and your training-load numbers (fitness, fatigue, eFTP, weight). Sleep, HRV and how-you-feel scores are **not** collected. You will receive a privacy notice that explains this in full.

## 8. After Legal Sign-Off: Collect All Wellness Data

Until the lawyer has reviewed the privacy documents, the sync keeps only training-load wellness fields (KB §11, `app_settings.wellness_scope = 'training_load'`). After sign-off and the updated privacy notice to riders:

```sql
update public.app_settings set value = '"all"' where key = 'wellness_scope';
```

Then run a backfill over the history you want (section 3) to fill in HRV, resting HR and sleep.

## 9. Ratings, Rider Type and CA

Every night at 03:15 UTC, after the sync, pg_cron calls `refresh-derived`. It runs four jobs in order (KB §6–7, §10) and logs one row in `sync_runs` with `job = 'refresh-derived'`:

1. Durability efforts for long rides of the last four days (section 10; this job logs its own row too).
2. The 60-day CP, W′ and FTP estimate per squad rider (`rider_cp_estimates`, model `cp60-1`). Show and track only; a failure here makes the run partial but does not stop it.
3. Ratings: every active rider is rated 1–20 with the active benchmark set and within the squad (`rider_ratings`).
4. Rider type, CA and PA from that day's ratings (`rider_ca_pa`).

Check last night's run (SQL editor):

```sql
select started_at, status, counts, errors
  from public.sync_runs where job = 'refresh-derived' order by started_at desc limit 1;
```

`failed` means the ratings failed and CA was not attempted; `partial` means the ratings were written but durability or CA had a problem. `errors` names the step. A durability problem does not stop the ratings: they use the efforts already stored.

**Run it by hand** after fixing data, or for a past day (one call per day, for example to fill the 28-day change arrows):

```bash
curl -s -X POST https://pweoamcptqpfelpcyxyp.supabase.co/functions/v1/refresh-derived \
  -H "x-cron-secret: <the CRON_SECRET value>" \
  -H "content-type: application/json" -d '{"as_of": "2026-10-14"}'
```

Leave out the body to work on today. Re-running a day is safe: each job replaces that day's rows.

What the reply tells you:

- `ratings.without_weight`: power bests left unrated because the rider has no body weight for W/kg.
- `ratings.without_benchmark`: attributes the active set has no benchmark for.
- `ca.without_power_profile`: rated riders without a type and CA because they do not have all six power ratings yet.
- `ca.with_pa`, `ca.without_pa_inputs`: riders with CA that got a PA band, and those that did not because their profile lacks a date of birth or training age (Settings → Rider Profiles).

`compute-ratings` and `compute-ca` run one job each, with the same header and body, and write no log row.

**Deploy** after `supabase db push --remote`, as the jobs read the `power_profile` and `body_mass_as_of` functions and the schedule is a migration:

```bash
supabase functions deploy refresh-derived
supabase functions deploy compute-ratings
supabase functions deploy compute-ca
```

## 10. Durability

`compute-durability` works on rides over 2 h: it fetches each ride's per-second power from intervals.icu (one API call per ride) and stores the best 1, 5 and 20 min power after 10, 20 and 30 kJ/kg of work in `durability_efforts` (KB §6). A rider needs a body weight for this. Each run logs one row in `sync_runs` with `job = 'compute-durability'`.

Deploy after `supabase db push --remote`:

```bash
supabase functions deploy compute-durability
```

Work on the last four days, or on every ride since a day (for example the 84 days the ratings look at):

```bash
curl -s -X POST https://pweoamcptqpfelpcyxyp.supabase.co/functions/v1/compute-durability \
  -H "x-cron-secret: <the CRON_SECRET value>" \
  -H "content-type: application/json" -d '{"from": "2026-08-20"}'
```

A run stops after 25 rides or 45 seconds. If the reply has a `next_after`, call again with `-d '{"after": "<next_after>"}'` until it is `null`.

What the reply tells you:

- `rides` and `efforts`: what was stored. A ride that already has efforts is not fetched again.
- `skipped`: rides left out because the rider has no body weight, the ride has no power stream, the stream is not one sample per second, or the ride never reaches 10 kJ/kg.
- `curve_check.max_diff_pct`: how far the stream's own best 1, 5 and 20 min power is from the ride's stored intervals.icu curve. It should be close to 0; a large value means the stream is not what the job assumes.

## 11. Add a Staff Member

Public sign-ups are off on the live project (agreed with Kosta, 20 November 2026), so nobody can create their own account; the sign-in form only sends links to existing accounts. Adding someone is a data edit: the coach asks, then:

1. Dashboard → Authentication → Users → **Add user** → **Create new user**, enter their email, tick **Auto Confirm User**, leave the password empty. (Or the admin API, `POST /auth/v1/admin/users` with `{"email": "…", "email_confirm": true}` and the service role key, never stored or printed.)
2. Give them a role in the SQL editor:
   ```sql
   insert into public.staff (user_id, role, display_name)
   select id, 'viewer', '<Name>' from auth.users where email = '<their email>';
   ```
   Roles: `coach` (everything except medical data, writes settings and tests), `analyst` (adds wellness and lab tests to performance), `medical` (kg, wellness, consented cycle data and medical markers), `viewer` (performance and ratings only). New staff start as `viewer` unless the coach says otherwise.
3. They request a link at `https://app.prolog-cycling.com/`. An account without a `staff` row signs in but sees "no access" and no data.

To remove someone, delete their user in Authentication → Users; the `staff` row goes with it.

## 12. Sign-In Email (Resend)

Magic links are sent through Resend (set up 20 November 2026), not the Supabase default sender, which allows only 2 emails an hour and only to organisation members.

- **Resend:** domain `prolog-cycling.com`, region Ireland (eu-west-1), API key `supabase-auth` with sending access to that domain only. The key lives only in Supabase's SMTP settings; to rotate it, create a new key in Resend, paste it there, then delete the old one.
- **DNS (Namecheap):** TXT `resend._domainkey`, CNAME `send` and CNAME `rsend` (values from the Resend domain page). The `@` MX and SPF records belong to Namecheap Private Email (the `@prolog-cycling.com` mailboxes) and stay as they are; `_dmarc` is `p=quarantine`, which Resend passes through DKIM.
- **Supabase** (Authentication → Emails → SMTP Settings): host `smtp.resend.com`, port 465, user `resend`, sender `no-reply@prolog-cycling.com`. Rate limits: 30 emails an hour, one link per address per minute. The magic-link subject is "Your PROLOG Dashboard Sign-In Link"; the template is edited in Authentication → Emails → Templates (the free plan only allows that while custom SMTP is on).
- **A link does not arrive:** check spam first, then Resend → Emails for the message and its status (delivered, bounced, or missing; missing means Supabase could not reach Resend, usually a wrong key). `auth.users.recovery_sent_at` shows when Supabase last sent a link to an address.

## 13. Local Development With Synthetic Riders

`supabase/seed.sql` (TODO 9.1) gives the local stack 12 fictional riders, so every view can be checked without real data: six months of rides with power curves, training load, durability efforts on long rides, two INSCYD tests each, planned 2027 races, Roster 2027 rows and a healthy sync log. Dates are relative to the day of the reset.

```bash
supabase start
pnpm db:seed      # supabase db reset --local, then the ratings, type, CA and PA jobs (weekly for 16 weeks and today)
pnpm dev:local    # the app against the local stack
```

Sign in with `coach@example.com` (coach), `viewer@example.com` (viewer) or `rider@example.com` (the rider portal, as the fictional seed-01): the magic link arrives in Mailpit at <http://127.0.0.1:54324>. The seed also adds five fictional calendar events around the day of the reset. `pnpm dev` without `:local` uses `apps/web/.env.local`, which points at the live project.

Never load the seed into the live project: no `supabase db push --include-seed`, no pasting it into the SQL editor. `seed:derive` refuses any database that is not on localhost.

## 14. 60-Day CP Check on Exported Data

Checks the 60-day CP and FTP estimate (KB §10) on real rides before trusting it. It compares the estimate with intervals.icu's rolling CP and FTP and with the lab AT, per rider, for today and for each lab test date. It reads two CSV exports and prints a table with athlete ids only. It writes nothing.

1. In the Supabase SQL editor, run each query below and download the result as CSV. Save both files **outside the repository** (it is public), for example in `~/prolog-data/`. Widen the 150 days so the window covers the 60 days before the oldest test.

   ```sql
   -- cp60-curves.csv: ride power curves (read-only, no body mass)
   select c.athlete_id,
          c.activity_id,
          c.start_date_local::date                 as ride_date,
          a.race,
          a.trainer,
          a.icu_ftp,
          (a.raw->>'icu_rolling_cp')::numeric      as icu_rolling_cp,
          (a.raw->>'icu_rolling_w_prime')::numeric as icu_rolling_w_prime,
          (a.raw->>'icu_rolling_ftp')::numeric     as icu_rolling_ftp,
          c.secs,
          c.watts
     from public.activity_power_curves c
     join public.activities a on a.id = c.activity_id
    where c.start_date_local >= current_date - 150
    order by c.athlete_id, c.start_date_local;
   ```

   ```sql
   -- cp60-tests.csv: lab test results
   select athlete_id, test_date, method::text, vo2max_ml_kg_min, vlamax_mmol_l_s, at_w
     from public.lab_tests
    order by test_date;
   ```

2. With the local stack running (`supabase start`; the priors come from the local database), run:

   ```bash
   pnpm cp60:check --curves ~/prolog-data/cp60-curves.csv --tests ~/prolog-data/cp60-tests.csv
   ```

   A path inside the repository is refused.

3. Read the table:
   - `status` and `confidence` are as on the threshold card.
   - Races count as maximal. The export has no W′bal depletion and no body mass, so the per-kg gates are skipped and confidence is at most medium.
   - `cp_minus_at` is CP minus the lab AT (MLSS). CP usually sits a little above MLSS (Micheli et al. 2025), so large gaps in either direction are worth a look.

4. Delete the exports when you are done.

## 15. Public Demo

`https://app.prolog-cycling.com/demo/` shows the app with the 12 fictional riders of the synthetic seed, for presentations. It has no sign-in and no backend: the Pages workflow builds it with `VITE_DEMO=1` and no Supabase settings, from a snapshot in `apps/web/src/data/demo/`. Entries made in the demo last for that visit only. The "Viewing As" switch in the header previews each staff role.

Refresh the snapshot after a model change, so the demo shows the current ratings, CA, PA and CP estimates:

```bash
pnpm db:seed          # local stack, synthetic seed, model jobs
pnpm demo:snapshot    # signs in as the seed coach and writes the snapshot
```

Then commit `apps/web/src/data/demo/` in a PR. The script reads the local stack only and refuses any rider that is not a seed rider (`seed-…`), so real rider data can never reach the public demo.

## 16. CP Tests: Schedule, Detect, Check

Riders do the 3 + 12 min Critical Power test at home with the guide `docs/cp-test-guide.pdf` (KB §10). The nightly job saves the result on its own (TODO 12.12).

1. **Schedule it.** In intervals.icu, put the library workout **CP Test Day** on each rider's calendar. When the rider rides that day, intervals.icu pairs the ride with the workout and the next night's job saves the test.
2. **Not on the calendar?** The rider adds **#cptest** to the ride's name in intervals.icu within 3 days of the ride (the nightly sync re-reads the last 4 days).
3. **Check it.** The test appears on the Tests page and the rider profile with an **Auto** badge. A matching ride that gave no test is listed under **Test Rides Not Saved** with the reason. To see every ride the job looked at:

   ```sql
   select ride_date, athlete_id, trigger, outcome, reason
     from power_test_detections
    order by ride_date desc
    limit 50;
   ```

4. **Nothing at all?** The ride most likely reached intervals.icu only through Strava, which the API does not serve (section 7): the rider needs Garmin, Wahoo or Zwift connected directly. Enter the efforts by hand on the Tests page meanwhile.
5. **Wrong test?** Delete it on the Tests page. The ride stays marked as looked at, so it is not saved again; enter the right numbers by hand.
6. **Rename the workout or the hashtag** (coach only; changes what the job matches from the next night):

   ```sql
   update app_settings
      set value = jsonb_set(value, '{workout_name}', '"CP Test Day"')
    where key = 'cp_test_detection';
   ```

   Update the rider guide and the workout's name in intervals.icu to match.

## 17. Deploys to the Live Project

Every merge to `main` deploys itself. The Supabase workflow's **Deploy to Live Project** job runs once the migration checks pass: it pushes pending migrations, then redeploys every Edge Function. Merging is the deploy, so there is no manual `db push` step any more. The front end goes out separately through the Pages workflow at the same time, so for a minute or two after a merge with a migration the app can ask for a column that is not there yet. That clears by itself.

**Access token.** The job needs a Supabase personal access token in the `production` environment of the GitHub repository:

1. Supabase dashboard → **Account** → **Access Tokens** → **Generate new token**, named `github-deploy`, from the account that owns Team Dashboard.
2. Store it without printing it:
   ```bash
   gh secret set SUPABASE_ACCESS_TOKEN --env production   # paste the token when asked
   ```
3. Re-run the last Supabase workflow on `main` (`gh run rerun <id>`) and check the deploy job is green.

When the token is missing or revoked, the job fails at **Access token is set** or at the first push step, and nothing on the live project changes. To rotate it, generate a new token, run step 2 again and revoke the old one.

**By hand** (an incident, or a deploy job that keeps failing), with CLI 3:

```bash
supabase db push --remote --dry-run
supabase db push --remote          # without --remote, CLI 3 pushes to the local stack
supabase functions deploy <name> --use-api
supabase migration list --remote   # the local and remote columns match
```

## 18. Riders: Accounts, Calendar and Profiles

Riders sign in to a small portal (KB §12): the team calendar, where they sign up for events, and My Profile (photo, location, Instagram). They never see ratings, tests, training data or notes. Everything here is done by the coach in the app; nothing needs SQL.

**Give a rider access**

1. Settings → **Rider Access**. Every rider synced from intervals.icu is listed; a rider appears only after her first sync.
2. Type her email beside her name → **Create Account**. This makes a login with no password, linked to her; no email is sent.
3. Tell her (WhatsApp is fine): open <https://app.prolog-cycling.com/>, enter that email, tap the link in the email **on the same phone or browser**. She lands on her calendar.

A link opened in another browser (for example from the mail app into a different browser) fails, because the app's sign-in links work only where they were requested; she requests a new one there. An email that already has a login (a staff member, another rider) is refused.

**Take access away:** Settings → Rider Access → **Remove Access**. The login is deleted at once; her sign-ups, profile details and photo stay with her rider record. To let her back in, create an account again.

**Run the calendar**

- Calendar → **New Event**: kind, title, dates, place, race category (races), website, whether riders sign up (on by default for races and camps), a description and the logistics (hotel, arrival and departure, schedule, other information). Every rider can read all of it; line breaks are kept and links become clickable.
- Riders sign up, edit their comment and withdraw until the day before the start (Leipzig time). After that only the coach changes the list: **Add Rider** and **Remove** on the event page.
- To call an event off and keep its details and list, **Edit Event** → Status **Cancelled**. **Delete** removes the event with its sign-ups.
- Other staff roles read the calendar but cannot change it.
- **Mandatory races:** Edit Event → tick **Mandatory for the team**. The race gets an amber border and a Mandatory badge in every calendar, riders' included. Only team events can be mandatory.
- **Athlete events:** riders propose their own (Calendar → **Propose Event**). They show with an Athlete Event tag and a dashed border, never on the website, and riders sign up as usual. The rider who proposed it edits or deletes it; the coach can too. When enough riders are in, open it and press **Make Team Event**: sign-ups stay, the rider can no longer edit it, and you can then tick Mandatory or put it on the website. To clean up, the coach can delete any athlete event.
- **Public website** (prolog-cycling.com/races): **Edit Event** → Website → tick **Show on the public website**, check the web address (filled in from the title; changing it later breaks old links to the race), and write the type, facts and website text. The site reads the change when a visitor next opens it, no rebuild needed. It shows only the title, dates, place, race category, the race's own website and these fields: never the description, logistics or who is going. Cancelling the event or removing the tick takes it off the site. A race photo is added in the website repo (`prolog-cycling`, `src/data/races.ts`), matched by the web address.

**Unsuitable photo or handle:** the coach can clear it in the database (`update public.rider_contact set avatar_path = null where athlete_id = '…'`, then delete the file in Storage → `avatars`); there is no button yet. The rider can replace it herself in My Profile.

**Privacy:** location, Instagram, photos and sign-ups are ordinary employee data (KB §11). Staff see location and Instagram; teammates see only names, photos, sign-ups and comments. Before the first invites, check whether the Art. 13 notice must mention the portal (open item in `docs/TODO.md`).

## 19. Calendar Emails (Resend)

Riders and staff get an email about 10 minutes after a team event is created, deleted or changed in a key detail (KB §12, TODO 13.9). pg_cron checks every 5 minutes and calls the `send-event-emails` Edge Function only when an event's last change is at least 10 minutes old.

- **One-time setup (Kosta, a secret):** in Resend → API Keys, create a key named `calendar-emails` with **Sending access** to `prolog-cycling.com` only. Then, from the repo, run `supabase secrets set RESEND_API_KEY=<key> --project-ref pweoamcptqpfelpcyxyp` (or Dashboard → Edge Functions → Secrets). The key lives only there, never in the repo. Until it is set, the function answers 503 and changes wait in the queue; once it is set, the next run sends them. To rotate it, create a new key, set it the same way, then delete the old one in Resend.
- **Sender:** `PROLOG Cycling Team <no-reply@prolog-cycling.com>`, one email per person. Links point to `https://app.prolog-cycling.com/`; set the `APP_URL` secret to change that.
- **Limits:** Resend's free plan sends 100 emails a day and 3,000 a month. With about 15 people that is roughly 6 event changes a day. Edits to the same event within 10 minutes count once. When the quota runs out, the rest waits and goes out the next day.
- **What was sent:** the coach can read `event_changes` (`select event_id, action, changed_at, sent_at, outcome from event_changes order by id desc limit 20`). `outcome` says `sent to N`, or why nothing was sent (no net change, nobody to email). Resend → Emails shows each delivery.
- **An email does not arrive:** check spam, then Resend → Emails. Then check `event_changes` for a row with no `sent_at` (still waiting or failing), then the function's logs (Dashboard → Edge Functions → send-event-emails → Logs, one `send_event_emails` line per run). `select status_code, content from net._http_response order by created desc limit 5` shows recent replies to pg_cron's calls.
- **Who gets it:** every staff login and every rider with an account, except whoever made all the changes. Anyone who switched Email Me Calendar Changes off gets no email, except for mandatory events. Deleting a login removes it from the list.

## 20. Kit Orders

Riders order their team kit and extra kit under **Kit** in the rider portal (KB §12, TODO 15.1). The first round, "Kit 2027", comes with the migration and closes by itself on 29 December 2026 at 23:59 Leipzig time.

After the merge has deployed (§17), riders see the Kit tab, but it says "You are not part of this kit order. Ask the coach." until the two steps below are done. Prices, bank details and names are never committed: the repo is public.

**1. Load the products**

1. Keep the catalogue in `~/prolog-data/kit-catalogue-2027.csv`. Prices are in cents (4000 is €40.00) and are exactly what riders pay.
2. Turn it into SQL. The script writes `kit-catalogue-2027.sql` beside the CSV, touches no database, and refuses any path inside the repo:
   ```bash
   pnpm kit:sql --csv ~/prolog-data/kit-catalogue-2027.csv
   ```
3. Read the file, then paste it into the Supabase dashboard → **SQL Editor** and run it. It is one transaction: all products or none.

To change a price, a size or a link, edit the CSV and do the same again: products are matched by name and updated, and nothing is deleted. Orders already saved keep their old price until the rider saves again. To take a product off the list: `update public.kit_products set active = false where name = '…';`.

**2. Add the participants**

Only the people you add take part. In the SQL Editor, list the riders and check the names (test athletes may be among them):

```sql
select id, name from public.athletes order by name;
```

Then add the riders by id, and anyone without an athlete record by name:

```sql
insert into public.kit_participants (round_id, athlete_id)
select r.id, a.id from public.kit_rounds r, public.athletes a
 where r.name = 'Kit 2027' and a.id in ('i…', 'i…');

insert into public.kit_participants (round_id, person_name)
select r.id, n from public.kit_rounds r, unnest(array['First Last', 'First Last']) as n
 where r.name = 'Kit 2027';
```

Check the count: 14 people take part.

```sql
select coalesce(a.name, p.person_name) as name, u.email is not null as can_sign_in
  from public.kit_participants p
  left join public.athletes a on a.id = p.athlete_id
  left join public.rider_accounts ra on ra.athlete_id = p.athlete_id
  left join auth.users u on u.id = ra.user_id
 order by 1;
```

A rider with `can_sign_in` false needs an account first (§18, Rider Access).

**3. Upload the design pictures** (optional)

Riders see them under **Kit Design**; without pictures the section is hidden. Keep them in `~/prolog-data/kit-design/`, never in the repo, which is public.

In the Supabase dashboard → **Storage** → **kit-design**, drop the files in, not inside a folder. JPEG, PNG or WebP, up to 2 MB each. The file name sets the order and the caption: `2-bib-shorts.webp` comes second as "Bib Shorts". To replace a picture, delete it and upload the new one.

**4. Tell the riders** to open <https://app.prolog-cycling.com/> → **Kit**, choose their sizes and press **Save Order**. Only a saved order counts. They can change it until the round closes.

**Run the round** (coach, **Kit** in the menu)

- **Orders:** who has ordered and who is missing, amount due and payment status. **Enter** or **Edit** saves an order for anyone, with or without a login, until the kit is ordered from the suppliers. Saving an order again uses today's prices.
- **Participants:** add riders, or people without a login by name. Someone with a saved order cannot be removed.
- **Pieces:** per product, size and leg length, with the minimum check ("Short by 2").
- **Products:** prices, sizes, links, minimums and position. Untick **Active** to take a product off the list; orders that have it keep it. You can edit here instead of loading the CSV again.
- **Deadline:** move the last minute to order (Leipzig time). The payment due date moves with it. A later time reopens a closed round.
- **Supplier Export** (from closed): product, size, leg length and pieces, with no names or prices. **Packing List:** who gets what.

**Close the round** (coach, after the deadline)

1. **Pieces:** for each product that is "Short by …", choose **Order Anyway** or **Cancel Extra Pieces**. Cancelling affects extra kit only; the rider sees "Cancelled: not enough orders" and pays less. Moving the deadline later clears these choices.
2. **Payment:** enter the account holder and IBAN. They are stored in the database only, and only riders who owe something see them, once the round is confirmed.
3. **Confirm Round:** the totals become final and riders see how to pay, with the reference KIT27 and their name. You can still correct an order. The deadline can no longer move, and there is no way back.
4. **Supplier Export**, place the order with the suppliers, then **Mark as Ordered**. The app names anyone who has not paid; it does not stop you. After this only the payment status changes, so check the IBAN before.
5. **Orders → Mark Paid** when a transfer arrives; **Undo Paid** takes it back. If a correction changes the amount of a paid order, the paid mark is removed and the page tells you.
