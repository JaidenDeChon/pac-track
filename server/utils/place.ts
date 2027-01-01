import type { Seat } from '#shared/types/search'

/**
 * States a place is in whose House district is not known for the Congress in session: the state has
 * redrawn, and the new map is not loaded. Their districts on the old map say nothing about who
 * represents the place now.
 */
export function statesWithoutDistrict(found: readonly { state: string }[], districts: readonly Seat[]): string[] {
  const known = new Set(districts.map(d => d.state))
  return [...new Set(found.map(f => f.state))].filter(s => !known.has(s)).sort()
}
