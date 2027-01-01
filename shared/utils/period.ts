/** The FEC two-year cycle shown by default ("2026" in the period switch). */
export const CURRENT_CYCLE = 2026

/** The `cycle` query value for every year on file. */
const CAREER = 'career'

/** The `cycle` query value for a period: the cycle year, or "career" for null. The inverse of parseCycle. */
export const cycleParam = (cycle: number | null): string => (cycle === null ? CAREER : String(cycle))

/**
 * Reads the `cycle` query value (PLAN.md, Routes): a cycle year or "career".
 * Returns the cycle year, or null for career. Anything else falls back to the current cycle.
 */
export function parseCycle(value: unknown): number | null {
  const v = Array.isArray(value) ? value[0] : value
  if (v === CAREER) return null
  const n = Number(v)
  return Number.isInteger(n) && n % 2 === 0 && n >= 1976 && n <= 2100 ? n : CURRENT_CYCLE
}

/** A period as the URL and file names write it: a cycle year, or "career". */
export const periodName = (cycle: number | null): string => (cycle === null ? 'career' : String(cycle))
