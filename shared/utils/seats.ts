import type { MappedSeat, Seat } from '../types/search'

/**
 * Seats as text, so the home page can ask for a reader's officials without sending their ZIP code:
 * "119-az-07" is Arizona's 7th district on the 119th Congress's map.
 */
export const seatKey = (s: Seat) => `${s.state}-${s.district}`
export const mappedSeatKey = (s: MappedSeat) => `${s.congress}-${seatKey(s)}`

const SEAT_PATTERN = /^(\d{3})-([a-z]{2})-(\d{2}|at-large)$/

/** Districts one ZIP code can reach into, counted once per map. The most in the Census file is 4 on one map. */
export const MAX_SEATS = 16

/** Reads a comma-separated list of seats. Null when any of it is malformed, or there are none or too many. */
export function parseSeatList(value: unknown): MappedSeat[] | null {
  if (typeof value !== 'string') return null
  const parts = value.split(',')
  if (parts.length > MAX_SEATS) return null
  const seats: MappedSeat[] = []
  for (const part of parts) {
    const match = SEAT_PATTERN.exec(part)
    if (!match) return null
    seats.push({ congress: Number(match[1]), state: match[2]!, district: match[3]! })
  }
  return seats
}

/** D.C. and the territories have a seat in the House and none in the Senate. */
export const STATES_WITHOUT_SENATORS: ReadonlySet<string> = new Set(['as', 'dc', 'gu', 'mp', 'pr', 'vi'])

/** Digits of a ZIP code sent to look up its districts. The full ZIP code stays in the browser. */
export const ZIP_PREFIX_LENGTH = 3

/** The longest ZIP code a reader can type: ZIP+4, of which the first five digits are used. */
export const ZIP_INPUT_LENGTH = '85001-1234'.length
