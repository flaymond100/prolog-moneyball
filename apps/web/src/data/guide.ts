import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@prolog/types'
import { DEMO, loadDemo } from '@/data/demo.ts'
import { supabase } from '@/lib/supabase.ts'

// The Metrics Guide reads the numbers it explains from the seed tables
// (benchmark_points, ca_weights, model_priors), so it never drifts from what
// the models use (CLAUDE.md: priors only in seed tables). All staff read them.

type Enums = Database['public']['Enums']

export interface GuideBenchmark {
  attribute: Enums['rating_attribute']
  method: Enums['benchmark_method']
  unit: string
  mean: number | null
  sd: number | null
  anchorValues: number[]
  anchorRatings: number[]
  status: Enums['evidence_status']
  citation: string
}

export interface GuideWeight {
  riderType: Enums['rider_type']
  attribute: Enums['rating_attribute']
  weight: number
  flatIndex: boolean
}

export interface GuidePrior {
  key: string
  model: string
  value: unknown
  unit: string
  label: string
  status: Enums['evidence_status']
}

export interface GuideModel {
  benchmarkSet: string | null
  benchmarks: GuideBenchmark[]
  weights: GuideWeight[]
  priors: GuidePrior[]
}

async function fetchGuideModel(): Promise<GuideModel | null> {
  if (supabase) return fetchGuideModelFrom(supabase)
  if (DEMO) return (await loadDemo()).guide
  // A dev build on mock data has no seed tables; the guide shows the method only.
  return null
}

/** The seed-table values the guide shows, read with any staff client. */
export async function fetchGuideModelFrom(client: SupabaseClient<Database>): Promise<GuideModel> {
  const [sets, points, weights, priors] = await Promise.all([
    client.from('benchmark_sets').select('id, name').eq('is_active', true),
    client
      .from('benchmark_points')
      .select(
        'set_id, attribute, method, unit, mean, sd, anchor_values, anchor_ratings, status, citation',
      ),
    client.from('ca_weights').select('rider_type, attribute, weight, flat_index'),
    client.from('model_priors').select('key, model, value, unit, label, status').order('key'),
  ])
  for (const result of [sets, points, weights, priors]) {
    if (result.error) throw new Error(result.error.message)
  }
  const active = sets.data?.[0] ?? null
  return {
    benchmarkSet: active?.name ?? null,
    benchmarks: (points.data ?? [])
      .filter((p) => p.set_id === active?.id)
      .map((p) => ({
        attribute: p.attribute,
        method: p.method,
        unit: p.unit,
        mean: p.mean,
        sd: p.sd,
        anchorValues: p.anchor_values ?? [],
        anchorRatings: p.anchor_ratings ?? [],
        status: p.status,
        citation: p.citation,
      })),
    weights: (weights.data ?? []).map((w) => ({
      riderType: w.rider_type,
      attribute: w.attribute,
      weight: w.weight,
      flatIndex: w.flat_index,
    })),
    priors: (priors.data ?? []).map((p) => ({
      key: p.key,
      model: p.model,
      value: p.value,
      unit: p.unit,
      label: p.label,
      status: p.status,
    })),
  }
}

export function useGuideModel() {
  return useQuery({ queryKey: ['guide-model'], queryFn: fetchGuideModel, staleTime: 10 * 60_000 })
}

/** A prior's value by key, as a number or a list of numbers; null when missing. */
export function priorValue(model: GuideModel | null | undefined, key: string): unknown {
  return model?.priors.find((p) => p.key === key)?.value ?? null
}
