import { DEFAULT_ISSUES, ISSUES, MAX_ISSUES } from './issues'

export type CardBillRule = 'latest-vote' | 'most-money' | 'most-scorecards'
export type Period = '2026' | 'career'

export interface ReaderSettings {
  issues: string[]
  cardBill: CardBillRule
  period: Period
}

export const CARD_BILL_RULES: { value: CardBillRule, label: string }[] = [
  { value: 'latest-vote', label: 'Latest floor vote' },
  { value: 'most-money', label: 'Most PAC money' },
  { value: 'most-scorecards', label: 'Most scorecards' }
]

export const DEFAULT_SETTINGS: ReaderSettings = {
  issues: [...DEFAULT_ISSUES],
  cardBill: 'latest-vote',
  period: '2026'
}

export const SETTINGS_KEY = 'pt-settings'

/** Reads stored settings, dropping anything unknown or malformed. Never throws. */
export function parseSettings(raw: string | null | undefined): ReaderSettings {
  if (!raw) return { ...DEFAULT_SETTINGS, issues: [...DEFAULT_SETTINGS.issues] }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return parseSettings(null)
  }
  const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  const known = new Set(ISSUES.map(i => i.slug))
  const issues = Array.isArray(obj.issues)
    ? [...new Set(obj.issues.filter((s): s is string => typeof s === 'string' && known.has(s)))].slice(0, MAX_ISSUES)
    : []
  return {
    issues: issues.length ? issues : [...DEFAULT_ISSUES],
    cardBill: CARD_BILL_RULES.some(r => r.value === obj.cardBill) ? obj.cardBill as CardBillRule : DEFAULT_SETTINGS.cardBill,
    period: obj.period === 'career' ? 'career' : '2026'
  }
}
