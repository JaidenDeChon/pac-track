import { PERIOD_KEY } from '#shared/utils/lobbying'
import { parseCycle } from '#shared/utils/period'

/** Query values that change what a card shows, and the values each one takes. */
const CARD_QUERY: Record<string, (value: string) => boolean> = {
  cycle: value => value === 'career' || String(parseCycle(value)) === value,
  quarter: value => PERIOD_KEY.test(value)
}

/** The only query keys a stored card differs by, so other keys can't make the server draw it again. */
export const CARD_VARIES_BY = `query=${Object.keys(CARD_QUERY).join('|')}`

/** Reads the period or quarter asked for. Null when a value isn't one, so made-up values draw nothing. */
export function readCardQuery(query: Record<string, unknown>): Record<string, string> | null {
  const asked: Record<string, string> = {}
  for (const [key, isValid] of Object.entries(CARD_QUERY)) {
    const value = query[key]
    if (value === undefined) continue
    if (typeof value !== 'string' || !isValid(value)) return null
    asked[key] = value
  }
  return asked
}
