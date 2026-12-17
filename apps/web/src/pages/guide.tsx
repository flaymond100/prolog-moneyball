import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { RatingChip } from '@/components/rating-chip.tsx'
import { priorValue, useGuideModel, type GuideModel } from '@/data/guide.ts'
import { ATTRIBUTES, attributeMeta, RIDER_TYPE_LABELS, RIDER_TYPES } from '@/data/labels.ts'
import { useRole } from '@/data/role-store.ts'
import type { AttributeId } from '@/data/types.ts'
import { formatNumber } from '@/lib/format.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Metrics Guide (requested by Kosta, 30 November 2026): what each metric means
// and how it is calculated, from the knowledge base (§4, §6–10). The numbers in
// the tables come from the seed tables, so the guide shows what the models use.

const SECTIONS = [
  { id: 'ratings', title: 'How to Read a Rating' },
  { id: 'data', title: 'Where the Data Comes From' },
  { id: 'power', title: 'Power Profile' },
  { id: 'durability', title: 'Durability' },
  { id: 'physiology', title: 'Physiology (Lab Tests)' },
  { id: 'type', title: 'Rider Type' },
  { id: 'ca', title: 'Current Ability (CA)' },
  { id: 'pa', title: 'Potential Ability (PA)' },
  { id: 'form', title: 'Form and Readiness' },
  { id: 'tests', title: 'FTP and Critical Power Tests' },
  { id: 'threshold', title: '60-Day Threshold Estimate' },
  { id: 'later', title: 'Not Built Yet' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const th = 'py-2 pr-4 text-left text-xs font-normal text-muted-foreground'
const td = 'py-2 pr-4 align-top'

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const title = SECTIONS.find((s) => s.id === id)?.title ?? id
  return (
    <div id={`guide-${id}`} className="scroll-mt-6">
      <Panel title={title}>
        <div className="max-w-3xl space-y-3 text-sm leading-relaxed text-foreground">
          {children}
        </div>
      </Panel>
    </div>
  )
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg bg-muted px-4 py-3 font-mono text-[0.8125rem] leading-6 whitespace-pre-wrap text-foreground">
      {children}
    </div>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

function Basis({ status }: { status: 'source' | 'prior' }) {
  return (
    <span
      className={
        status === 'source' ? 'text-xs text-foreground' : 'text-xs text-muted-foreground italic'
      }
    >
      {status === 'source' ? 'Published source' : 'Provisional prior'}
    </span>
  )
}

/** Shown in a table's place on a build without the database. */
function NoValues() {
  return (
    <p className="text-xs text-muted-foreground">
      The current values appear here on the live dashboard (this build has no database).
    </p>
  )
}

function num(value: unknown, decimals = 2): string {
  return typeof value === 'number' ? formatNumber(value, decimals) : '—'
}

/** Up to two decimals, without trailing zeros (85 not 85.00, 4.2 not 4.20). */
function trim(value: number | null | undefined): string {
  if (typeof value !== 'number') return '—'
  return formatNumber(value, Number.isInteger(value * 10) ? (Number.isInteger(value) ? 0 : 1) : 2)
}

function attributeName(id: string): string {
  return ATTRIBUTES.some((a) => a.id === id) ? attributeMeta(id as AttributeId).label : id
}

// --- Tables from the seed tables -------------------------------------------

function BenchmarkTable({ model }: { model: GuideModel }) {
  const order = ATTRIBUTES.map((a) => a.id as string)
  const rows = [...model.benchmarks].sort(
    (a, b) => order.indexOf(a.attribute) - order.indexOf(b.attribute),
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className={th}>
              Attribute
            </th>
            <th scope="col" className={th}>
              Method
            </th>
            <th scope="col" className={th}>
              Values
            </th>
            <th scope="col" className={th}>
              Basis
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.attribute} className="border-b last:border-0">
              <td className={td}>{attributeName(b.attribute)}</td>
              <td className={td}>{b.method === 'z_score' ? 'Z-score' : 'Anchors'}</td>
              <td className={`${td} tabular-nums`}>
                {b.method === 'z_score'
                  ? `μ ${trim(b.mean)} ${b.unit}, σ ${trim(b.sd)}`
                  : b.anchorValues
                      .map((v, i) => `${trim(v)} → ${trim(b.anchorRatings[i])}`)
                      .join(', ') + ` (${b.unit})`}
              </td>
              <td className={td}>
                <Basis status={b.status} />
                <div className="text-xs text-muted-foreground">{b.citation}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function WeightsTable({ model }: { model: GuideModel }) {
  const weight = (type: string, attribute: string) =>
    model.weights.find((w) => w.riderType === type && w.attribute === attribute)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className={th}>
              Attribute
            </th>
            {RIDER_TYPES.map((t) => (
              <th key={t} scope="col" className={`${th} text-right`}>
                {RIDER_TYPE_LABELS[t]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ATTRIBUTES.map((a) => (
            <tr key={a.id} className="border-b last:border-0">
              <td className={td}>{a.label}</td>
              {RIDER_TYPES.map((t) => {
                const w = weight(t, a.id)
                return (
                  <td key={t} className={`${td} text-right tabular-nums`}>
                    {w ? `${formatNumber(w.weight)}%` : '—'}
                    {w?.flatIndex && (
                      <span className="block text-xs text-muted-foreground">flat index</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PrototypeTable({ model }: { model: GuideModel }) {
  const durations = ['5 s', '30 s', '1 min', '5 min', '20 min', '60 min']
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className={th}>
              Type
            </th>
            {durations.map((d) => (
              <th key={d} scope="col" className={`${th} text-right`}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RIDER_TYPES.map((t) => {
            const shape = priorValue(model, `type.prototype.${t}`)
            const values = Array.isArray(shape) ? shape : []
            return (
              <tr key={t} className="border-b last:border-0">
                <td className={td}>{RIDER_TYPE_LABELS[t]}</td>
                {durations.map((d, i) => (
                  <td key={d} className={`${td} text-right tabular-nums`}>
                    {typeof values[i] === 'number' ? formatNumber(values[i], 1, true) : '—'}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function PriorTable({ model, prefix }: { model: GuideModel; prefix: string }) {
  const rows = model.priors.filter((p) => p.model === prefix)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className={th}>
              Prior
            </th>
            <th scope="col" className={`${th} text-right`}>
              Value
            </th>
            <th scope="col" className={th}>
              Basis
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.key} className="border-b last:border-0">
              <td className={td}>{p.label}</td>
              <td className={`${td} text-right tabular-nums`}>
                {Array.isArray(p.value) ? p.value.join(', ') : String(p.value)} {p.unit}
              </td>
              <td className={td}>
                <Basis status={p.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// --- Page --------------------------------------------------------------------

export function GuidePage() {
  const { data: model, isError, error } = useGuideModel()
  const role = useRole()
  const p = (key: string, decimals = 2) => num(priorValue(model, key), decimals)
  // A prior shown in another unit (0.92 as 92%, 1800 s as 30 min); a dash until loaded.
  const scaled = (key: string, factor: number, decimals = 0) => {
    const value = priorValue(model, key)
    return num(typeof value === 'number' ? value * factor : null, decimals)
  }

  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <div className="space-y-1">
        <h1 id="page-title" className="text-2xl font-semibold">
          Metrics Guide
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          What each metric means and how the dashboard calculates it. The numbers in the tables are
          read from the database, so they always match what the models use
          {model?.benchmarkSet ? ` (benchmark set: ${model.benchmarkSet})` : ''}. For worked
          examples and how to read each number, see the{' '}
          <Link to="/docs" className="font-medium text-rider-a-ink underline underline-offset-2">
            Documentation
          </Link>
          .
        </p>
        {isError && (
          <p role="alert" className="text-sm text-rating-band-1">
            The current values could not be loaded: {error.message}
          </p>
        )}
      </div>

      <nav aria-label="Guide Sections" className="flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              document.getElementById(`guide-${s.id}`)?.scrollIntoView({ behavior: 'smooth' })
            }}
            className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {s.title}
          </button>
        ))}
      </nav>

      <Section id="ratings">
        <p>
          Every attribute is rated from 1 to 20. A rating of 15 is the mean of female professional
          riders, so 15 means &ldquo;pro level&rdquo; and 20 is about two standard deviations above
          it.
        </p>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={3} /> 1–5
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={8} /> 6–10
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={13} /> 11–15
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={18} /> 16–20
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={13} lowConfidence /> low confidence
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RatingChip rating={13} lowConfidence modelled /> rated on the fitted curve
          </span>
        </div>
        <Bullets
          items={[
            <>
              <strong>Hatched chip, low confidence:</strong> a power rating is high confidence when
              at least 3 different days in the last 84 days reach 95% of the rider&rsquo;s best for
              that duration. Otherwise it is low confidence and counts at half weight in CA.
            </>,
            <>
              <strong>Arrow:</strong> the change in the rating over the last 28 days, shown only
              when the whole-number rating moved by at least {p('ratings.change_arrow_min', 0)}{' '}
              points, since one point is close to the normal effort-to-effort variation. Hover for
              the exact change.
            </>,
            <>
              <strong>W/kg | W switch</strong> (Squad, Compare): in W/kg, power ratings compare the
              rider with the pro benchmarks below. In W, each power rating is the rider&rsquo;s rank
              by absolute watts within the squad, so riders without a body weight get ratings too.
            </>,
            <>
              <strong>Squad-relative mode</strong> (Settings): ranks every rating within the squad
              instead of against the pros. Only riders in the Squad cohort are ranked; with fewer
              than two riders there is no squad rating.
            </>,
          ]}
        />
        <Formula>
          {`percentile = (rank − 1) ÷ (riders − 1)     ties share their average rank
squad rating = 1 + 19 × percentile          weakest 1, strongest 20`}
        </Formula>
      </Section>

      <Section id="data">
        <Bullets
          items={[
            <>
              <strong>intervals.icu, every night at 02:30 UTC:</strong> rides and wellness from the
              last 4 days, power curves (last 42 days, last 84 days and the season), and planned
              workouts and races for the next 56 days. Older history needs a backfill.
            </>,
            <>
              <strong>Strava:</strong> rides that reach intervals.icu only through Strava are
              skipped, because they come back mostly empty and their files cannot be downloaded.
              Riders should connect Garmin, Wahoo, Hammerhead or Zwift to intervals.icu directly.
            </>,
            <>
              <strong>Models, every night at 03:15 UTC:</strong> the 60-day threshold estimate,
              ratings, rider type, CA and PA are recalculated from the synced data.
            </>,
            <>
              <strong>Entered by staff:</strong> lab tests, measurements and power tests (Tests),
              and rider profiles such as date of birth, training age and cohort (Settings).
            </>,
            <>
              <strong>Body weight for W/kg:</strong> the weight nearest the effort date from a lab
              test, a measurement or intervals.icu wellness. On equally near days a lab test wins,
              then a measurement, then wellness. Without any weight there is no W/kg, so no W/kg
              rating, no type and no CA. Weights are visible to coach and medical staff only.
            </>,
          ]}
        />
      </Section>

      <Section id="power">
        <p>
          Six durations, each the best mean power the rider produced in the last 84 days: Sprint 5
          s, Anaerobic 30 s, Punch 1 min, VO2 5 min, Threshold 20 min and Endurance 60 min. The
          season curve is shown alongside on the rider profile.
        </p>
        <Formula>
          {`W/kg = best watts ÷ body weight

z-score:  rating = 15 + 2.5 × (W/kg − μ) ÷ σ        clamped to 1–20
anchors:  straight lines between the anchor points, extended beyond
          them with the nearest slope, clamped to 1–20`}
        </Formula>
        <p>
          <strong>Untested durations.</strong> A power–duration curve (OmPD, Puchowicz et al. 2020)
          is fitted to the rider&rsquo;s 84-day bests from 1 s to 60 min, leaning towards her best
          efforts (expectile τ = {p('curve.expectile_tau', 1)}). When a best is below{' '}
          {scaled('curve.untested_ratio', 100)}% of the curve, she has not gone all out at that
          duration lately: the rating uses the curve value instead, at low confidence, with a
          &ldquo;Modelled&rdquo; badge. Beyond {scaled('curve.tcp_max_s', 1 / 60)} minutes the curve
          counts only when there is a longer effort to fit it to.
        </p>
        <Formula>
          {`P(t) = W′/t × (1 − e^(−t × (Pmax − CP) / W′)) + CP
       − A × ln(t ÷ TCPmax)        only beyond TCPmax`}
        </Formula>
        <p>
          <strong>Current and capacity.</strong> The ratings shown, rider type and CA use the
          current lens: the best of the last 84 days. PA and &ldquo;CA in 12 months&rdquo; use
          capacity: the best of the last {p('capacity.window_days', 0)} days, each effort reduced by{' '}
          {p('capacity.decay_pct_per_week', 1)}% per full week once it is more than{' '}
          {p('capacity.grace_days', 0)} days old, and never below the current value. The pro norms
          are record values from several seasons, so capacity is the closer match for long-term
          judgements.
        </p>
        <Formula>
          {`capacity = max over rides in the window of
           value × (1 − ${p('capacity.decay_pct_per_week', 1)}%)^(full weeks beyond ${p('capacity.grace_days', 0)} days)`}
        </Formula>
        <p className="text-muted-foreground">
          Never compare intervals.icu eFTP with the 60-minute benchmark: eFTP is an estimate, the
          benchmarks are measured best efforts.
        </p>
        {model ? <BenchmarkTable model={model} /> : <NoValues />}
      </Section>

      <Section id="durability">
        <p>
          How much of her fresh power a rider still has after hard work. It comes from rides over 2
          hours: the work done so far is added up second by second in kJ per kg of body weight, and
          the best 5-minute and 20-minute power after 10, 20 and 30 kJ/kg is stored.
        </p>
        <Formula>
          {`retained % = best power after the work ÷ fresh 84-day best for that duration
             (never above 100%)

durability = mean of the retained % values she has among
             5 min and 20 min after 20 and 30 kJ/kg`}
        </Formula>
        <p>
          The value is rated with the durability anchors in the Power Profile table. It is always
          treated as low confidence for now, so it counts at half weight in CA: training rides
          rarely end in a maximal effort, so retained % tends to understate durability. How it is
          measured is under review.
        </p>
      </Section>

      <Section id="physiology">
        <Bullets
          items={[
            <>
              <strong>Source:</strong> INSCYD lab tests, lab step tests (with LT1, LT2, MAP and
              heart rates) and INSCYD field tests (PPD), entered on the Tests page. Field tests are
              modelled estimates and carry a &ldquo;modelled&rdquo; badge.
            </>,
            <>
              <strong>Rated:</strong> VO2max (mL/kg/min), with the anchors in the Power Profile
              table. It counts for 5% of CA.
            </>,
            <>
              <strong>Shown, not rated:</strong> VLamax, FatMax, CarbMax and the anaerobic threshold
              (AT). A high VLamax nudges the rider type towards Sprinter.
            </>,
            <>
              <strong>Meaningful change:</strong> a change between two tests counts only when it is
              larger than the typical error set for that metric in Settings.
            </>,
          ]}
        />
      </Section>

      <Section id="type">
        <p>
          The rider type comes from the shape of the power profile, not its level: a climber can
          rate low overall and still be a climber.
        </p>
        <Formula>
          {`shape     = the six power ratings minus their own mean
score     = −(distance from the type's prototype)² + bonus
P(type)   = softmax(score ÷ τ)        τ = ${p('type.softmax_tau', 0)}`}
        </Formula>
        {model ? <PrototypeTable model={model} /> : <NoValues />}
        <Bullets
          items={[
            <>
              <strong>Bonuses:</strong> Sprinter +{p('type.bonus.sprinter', 1)} when lab VLamax ≥{' '}
              {p('type.bonus.sprinter_vlamax_min', 1)} mmol/L/s; Rouleur/TT +
              {p('type.bonus.rouleur_tt', 1)} when flat-equivalent 20-minute W/kg is at or above the
              squad&rsquo;s {p('type.bonus.rouleur_tt_abs20_percentile_min', 0)}th percentile.
            </>,
            <>
              <strong>No body-mass bonus:</strong> rider type never reads body mass. A weight
              threshold would work as a weight target, and the W/kg shape already shows climbing
              ability.
            </>,
            <>
              <strong>Override:</strong> a type set in Settings replaces the result and CA then uses
              that type&rsquo;s weights at 100%.
            </>,
            <>
              <strong>Needs all six power ratings.</strong> Until then the rider has no type (shown
              as &ldquo;No Type Yet&rdquo; on Scatter) and no CA.
            </>,
          ]}
        />
      </Section>

      <Section id="ca">
        <p>
          CA is one number for how good the rider is now: a weighted mean of her ratings, with
          weights blended by how likely each rider type is.
        </p>
        <Formula>
          {`flat-equivalent W/kg = W/kg × (body mass ÷ ${p('flat.reference_mass_kg', 0)} kg)^(1 − ${p('flat.mass_exponent', 2)})

weight of attribute i:  wᵢ = Σ P(type) × W(type, i)
CA = Σ wᵢ × cᵢ × ratingᵢ ÷ Σ wᵢ × cᵢ

c = 1.0 high confidence, 0.5 low confidence
a missing attribute (e.g. no lab test) drops out and the rest re-weight`}
        </Formula>
        <Bullets
          items={[
            <>
              For Rouleur/TT, the 20 and 60-minute shares use the flat-ground index: on the flat,
              ability scales with power per kg^{p('flat.mass_exponent', 2)} rather than per kg
              (Padilla et al. 1999). The W/kg is converted to what a{' '}
              {p('flat.reference_mass_kg', 0)}-kg rider would need and rated with the same
              benchmark, so a heavier rider gains and a lighter one loses a little, and no rating
              depends on who else is in the squad. Every other type uses W/kg.
            </>,
            <>Shown as 1–20 with one decimal, as 0–200 (CA × 10) and as stars (CA ÷ 4).</>,
          ]}
        />
        {model ? <WeightsTable model={model} /> : <NoValues />}
      </Section>

      <Section id="pa">
        <p>
          PA is the CA the rider is projected to reach at her peak age, shown as a median with a
          P10–P90 band, never as a single number. It is simulated {p('pa.draws', 0)} times per rider
          with random variation in how fast she improves and when she peaks.
        </p>
        <Formula>
          {`each year until peak age:
  value × (1 + g(training age) × duration multiplier × age factor)

g(t) = g0 × e^(−decay × t)       gains shrink as training age grows
age factor: full gains until 3 years before peak, tapering to none
            2 years after peak, a small decline from 31

PA for one draw = max(projected CA, current CA)`}
        </Formula>
        <Bullets
          items={[
            <>
              It grows capacity values (see Power Profile), not the 84-day bests; the floor is
              today&rsquo;s CA.
            </>,
            <>Total gains are capped per duration; durability never goes above 100% retained.</>,
            <>
              Two small bonuses: a lab VO2max well above the 5-minute rating, and a young high-CA
              rider (short training age).
            </>,
            <>
              &ldquo;CA in 12 months&rdquo; is the same simulation one year ahead without the floor,
              so declines after 31 stay visible.
            </>,
            <>
              Needs date of birth and training age in the rider profile. The priors are provisional
              and recalibrated on squad data after each season.
            </>,
          ]}
        />
        {role === 'coach' ? (
          model ? (
            <PriorTable model={model} prefix="pa" />
          ) : (
            <NoValues />
          )
        ) : (
          <p className="text-xs text-muted-foreground">
            The PA priors are shown to the coach only (Settings).
          </p>
        )}
      </Section>

      <Section id="form">
        <Bullets
          items={[
            <>
              <strong>CTL, ATL and TSB:</strong> fitness (42-day load), fatigue (7-day load) and
              form from intervals.icu. TSB = CTL − ATL; negative means tired, positive means fresh.
            </>,
            <>
              <strong>Ramp rate:</strong> how fast CTL is rising per week, from intervals.icu.
            </>,
            <>
              <strong>eFTP:</strong> intervals.icu&rsquo;s estimated FTP, the latest value of each
              week. Shown as a trend only, never rated.
            </>,
          ]}
        />
        <p>
          <strong>Readiness light.</strong> Each marker has a normal band. HRV, resting HR and sleep
          are optional, as not every rider wears a device. A marker counts only with at least{' '}
          {p('readiness.min_hrv_readings_7d', 0)} readings in the last 7 days; missing data is never
          guessed.
        </p>
        <Bullets
          items={[
            <>
              HRV: 7-day mean of ln rMSSD within ±{p('readiness.ln_rmssd_band_sd', 1)} SD of her own
              60-day baseline (never compared between riders)
            </>,
            <>
              Resting HR: no more than {p('readiness.resting_hr_rise_max', 0)} bpm above her 60-day
              baseline
            </>,
            <>
              Wellness composite: not more than {p('readiness.wellness_band_sd', 0)} SD below its
              60-day mean
            </>,
            <>Sleep: at least {p('readiness.sleep_min_hours', 1)} hours</>,
          ]}
        />
        <Formula>
          {`green  all counted markers in band
amber  one counted marker out
red    ${p('readiness.red_min_markers', 0)} or more counted markers out for ${p('readiness.red_min_days', 0)} or more days in a row
grey   no marker counts ("No readiness data")`}
        </Formula>
        <p className="text-muted-foreground">
          Until the privacy documents are signed off, the sync keeps training-load wellness only, so
          readiness lights stay grey.
        </p>
      </Section>

      <Section id="tests">
        <Formula>
          {`FTP (20-minute test) = ${p('ftp.factor_20min', 2)} × mean power of the 20-minute effort

Critical Power (2–4 maximal efforts of 2–20 minutes):
  work = W′ + CP × duration          least-squares line
  CP in W, W′ in kJ, R² with 3 or more efforts`}
        </Formula>
        <Bullets
          items={[
            <>
              No valid CP when CP or W′ would not be positive, e.g. a longer effort at higher power.
            </>,
            <>
              A CP test is flagged, not rejected, when W′ is outside {p('cp60.wprime_jkg_min', 0)}–
              {p('cp60.wprime_jkg_max', 0)} J/kg or CP outside {p('cp60.cp_wkg_min', 1)}–
              {p('cp60.cp_wkg_max', 1)} W/kg, using the body mass on the test day. A W′ that low
              usually means the short effort was not all-out; that high, the long one.
            </>,
            <>
              Saved automatically each night (Auto badge) from a ride paired with the planned
              workout &ldquo;CP Test Day&rdquo; or with &ldquo;#cptest&rdquo; in its name: the
              ride&rsquo;s best 3 and 12-minute power. One test per rider and day; a test entered by
              hand wins.
            </>,
            <>
              Shown and tracked only: FTP and CP do not change ratings, type, CA or PA, which use
              the power curves.
            </>,
          ]}
        />
      </Section>

      <Section id="threshold">
        <p>
          CP, W′ and FTP worked out every night from training data, so zones and load have a
          threshold between tests. The points are the best power at each duration from 2 to 20
          minutes over the last {p('cp60.window_days', 0)} days of rides, races and power tests.
        </p>
        <Formula>
          {`envelope line:  work = W′ + CP × duration
  on or above every point, with the smallest total gap
  (training efforts are lower bounds, so least squares would run low)

FTP = ${p('ftp.factor_20min', 2)} × (CP + W′ ÷ 1200)`}
        </Formula>
        <Bullets
          items={[
            <>
              <strong>Checks:</strong> one effort at {p('cp60.short_max_s', 0)} s or shorter and one
              at {p('cp60.long_min_s', 0)} s or longer set the line, from at least{' '}
              {p('cp60.min_activities', 0)} different rides; CP between {p('cp60.cp_wkg_min', 1)}{' '}
              and {p('cp60.cp_wkg_max', 1)} W/kg and W′ between {p('cp60.wprime_jkg_min', 0)} and{' '}
              {p('cp60.wprime_jkg_max', 0)} J/kg. Without a body weight the per-kg check is skipped
              and confidence is at most medium.
            </>,
            <>
              <strong>Confidence:</strong> high when the checks pass and a race, a power test or a
              ride where intervals.icu saw W′ nearly emptied is in the window; medium when the
              checks pass; low when they fail.
            </>,
            <>
              <strong>Needs Review:</strong> CP moved more than {p('cp60.jump_review_pct', 0)}% from
              an estimate at most {p('cp60.jump_review_days', 0)} days old.
            </>,
            <>
              <strong>Carried Forward, then Stale:</strong> without a valid fit the last valid CP is
              reduced by {p('cp60.fallback_decay_pct_per_week', 1)}% per full week and W′ kept;
              after {p('cp60.stale_after_weeks', 0)} weeks the card asks for a CP check (3 + 12 min
              all-out, or the INSCYD PPD efforts).
            </>,
            <>
              Shown and tracked only: the estimate does not change ratings, type, CA or PA. W′ is
              the least reliable part, so it is shown but never rated, and 60-minute power is never
              read off the CP line. The card shows intervals.icu&rsquo;s eFTP and rolling CP for
              comparison.
            </>,
          ]}
        />
      </Section>

      <Section id="later">
        <p>Planned in the knowledge base, not in the dashboard yet:</p>
        <Bullets
          items={[
            'Efficiency: efficiency factor on easy rides and decoupling on rides over 2 hours',
            'Consistency: planned versus completed load, 12-week compliance, indoor and outdoor share',
            'Load projection: TSB on race days from planned workouts, with lighter and heavier scenarios',
            'Capacity forecast: 8-week trend of eFTP and 5 and 20-minute power with an 80% interval',
            'Model audit: past PA and forecasts against what actually happened',
          ]}
        />
      </Section>
    </section>
  )
}
