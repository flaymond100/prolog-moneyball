// Flat-ground index (KB §6, metrics v2, agreed with Kosta 30 November 2026).
// Level-ground ability scales with power per kg^0.32 and climbing with W/kg
// (Padilla et al. 1999). Expressed as W/kg at a reference mass, it is rated with
// the W/kg benchmark points; ranking it is the same as ranking W · kg^−e.

/** W/kg × (m / m_ref)^(1 − e): the W/kg a rider of the reference mass would need on the flat. */
export function flatEquivalentWkg(
  wkg: number,
  massKg: number,
  exponent: number,
  referenceMassKg: number,
): number {
  return wkg * (massKg / referenceMassKg) ** (1 - exponent)
}
