import type { LatestOfficial, LatestResult, ZipSeat } from '#shared/types/latest'
import type { Seat } from '#shared/types/search'
import { congressOn } from '#shared/utils/congress'
import { seatKey, STATES_WITHOUT_SENATORS } from '#shared/utils/seats'
import { seatLabel } from '#shared/utils/search'
import { stateName } from './states'

/**
 * The reader's own place, saved in the browser only (no account). `zip` and `picked` are the reader's
 * choices, and all that an account would need to keep; the rest is worked out from them again.
 */
export interface HomePlace {
  zip: string
  /** The district the reader picked for a ZIP code that covers more than one ("az-01"), or null. */
  picked: string | null
  /** Districts the ZIP code reaches into, on each map the Census Bureau has published. */
  seats: ZipSeat[]
  seats_as_of: string | null
  seats_source_url: string | null
  /** The day the districts were last looked up. */
  checked_on: string
  /** What the page last showed, so it can hold the same space while it loads. */
  shape: HomeShape
}

export interface HomeShape {
  cards: number
  picker: boolean
}

export const HOME_PLACE_KEY = 'pt-home-place'

const SENATORS_PER_STATE = 2
export const DEFAULT_SHAPE: HomeShape = { cards: SENATORS_PER_STATE + 1, picker: false }

/**
 * Room for both states' senators and every representative of the ZIP codes that cross the most lines.
 * The styles in pages/index.vue have a rule for each number of cards below it.
 */
export const MAX_CARDS = 8

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

function isZipSeat(v: unknown): v is ZipSeat {
  return isObject(v) && Number.isInteger(v.congress) && typeof v.land_share === 'number'
    && typeof v.state === 'string' && /^[a-z]{2}$/.test(v.state)
    && typeof v.district === 'string' && /^(\d{2}|at-large)$/.test(v.district)
}

function parseShape(v: unknown): HomeShape {
  if (!isObject(v) || !Number.isInteger(v.cards)) return DEFAULT_SHAPE
  return { cards: Math.min(Math.max(v.cards as number, 1), MAX_CARDS), picker: v.picker === true }
}

/** Reads the saved place. Null when there is none, or when it is malformed. Never throws. */
export function parseHomePlace(raw: string | null | undefined): HomePlace | null {
  let data: unknown
  try {
    data = JSON.parse(raw ?? 'null')
  } catch {
    return null
  }
  if (!isObject(data) || typeof data.zip !== 'string' || !/^\d{5}$/.test(data.zip)) return null
  if (!Array.isArray(data.seats) || !data.seats.length || !data.seats.every(isZipSeat) || !isDay(data.checked_on)) return null
  return {
    zip: data.zip,
    picked: typeof data.picked === 'string' ? data.picked : null,
    seats: data.seats,
    seats_as_of: isDay(data.seats_as_of) ? data.seats_as_of : null,
    seats_source_url: typeof data.seats_source_url === 'string' && data.seats_source_url.startsWith('https://') ? data.seats_source_url : null,
    checked_on: data.checked_on,
    shape: parseShape(data.shape)
  }
}

const DAY_MS = 86_400_000
/** Districts can change in the middle of a Congress, when a court orders a new map. */
const RECHECK_AFTER_DAYS = 30
/** Data loads once a night, so a missing map can be there the next day. */
const RECHECK_MISSING_MAP_AFTER_DAYS = 1

/**
 * True when the saved districts are due another look: after a month, once a new Congress has started,
 * or the next day while they have none on the map of the Congress in session.
 */
export function needsRecheck(place: HomePlace, now: Date): boolean {
  const checked = new Date(`${place.checked_on}T00:00:00Z`)
  const congress = congressOn(now)
  const days = place.seats.some(s => s.congress === congress) ? RECHECK_AFTER_DAYS : RECHECK_MISSING_MAP_AFTER_DAYS
  return now.getTime() - checked.getTime() > days * DAY_MS || congress !== congressOn(checked)
}

/**
 * Runs in the page's head, before anything is drawn. The home page is the same file for everyone, with
 * both views in it; this marks which one the reader gets, so the other is never seen. See pages/index.vue.
 */
export const HOME_BOOT_SCRIPT = `(function () {
  try {
    var root = document.documentElement
    if (new URLSearchParams(location.search).get('q')) return void (root.dataset.home = 'results')
    var place = JSON.parse(localStorage.getItem('${HOME_PLACE_KEY}'))
    if (!place || !place.zip) return
    var shape = place.shape || ${JSON.stringify(DEFAULT_SHAPE)}
    root.dataset.home = 'officials'
    root.dataset.homeCards = shape.cards
    root.dataset.homePicker = shape.picker
  } catch (e) {}
})()`

// What the page shows ---------------------------------------------------------------

export interface DistrictOption {
  key: string
  label: string
  /** Share of the ZIP code's land, or null when the district comes from another map. */
  land_share: number | null
}

/** A seat with no one to show, and why. */
export interface EmptySeat {
  key: string
  office: string
  reason: string
}

export type HomeCard
  = | { kind: 'official', key: string, office: string, official: LatestOfficial, possible: number }
    | { kind: 'empty', key: string, seat: EmptySeat }

export interface HomeView {
  /** The districts to pick from; empty when the ZIP code is in one district. */
  options: DistrictOption[]
  /** The picked district, or null when all of them are shown. */
  picked: string | null
  /** States of all the options, for a ZIP code that crosses a state line. */
  states: string[]
  cards: HomeCard[]
  notes: string[]
}

const NO_ONE_ON_FILE = 'No one is on file for this seat. It may be vacant, or its new member may not be in the data yet.'

/** "U.S. Senator, Arizona", "U.S. Representative, AZ-07", "Delegate, Guam". */
export function memberOffice(o: { chamber: 'lower' | 'upper', state: string, district: string | null }): string {
  if (o.chamber === 'upper') return `U.S. Senator, ${stateName(o.state)}`
  if (o.state === 'pr') return `Resident Commissioner, ${stateName(o.state)}`
  if (STATES_WITHOUT_SENATORS.has(o.state)) return `Delegate, ${stateName(o.state)}`
  return `U.S. Representative, ${o.district === 'at-large' ? stateName(o.state) : seatLabel(o.state, o.district)}`
}

function noSenatorsNote(state: string): string {
  const member = state === 'pr' ? 'Its Resident Commissioner' : 'Its delegate'
  return `${stateName(state)} has no senators. ${member} can vote in House committees, but not when the House passes a bill.`
}

const newMapReason = (state: string) =>
  `${stateName(state)} drew new House districts. Your representative shows here once the Census Bureau publishes which ZIP codes are in each one.`

const unique = <T>(list: T[]) => [...new Set(list)]

function districtOptions(place: HomePlace, districts: Seat[]): DistrictOption[] {
  const share = (seat: Seat) => place.seats.find(s => seatKey(s) === seatKey(seat))?.land_share ?? null
  return districts
    .map(d => ({ key: seatKey(d), label: seatLabel(d.state, d.district), land_share: share(d) }))
    .sort((a, b) => (b.land_share ?? 0) - (a.land_share ?? 0) || a.key.localeCompare(b.key))
}

/** The cards, picker and notes for a saved place. With no district picked, every possible representative is shown. */
export function homeView(place: HomePlace, latest: LatestResult): HomeView {
  const options = districtOptions(place, latest.districts)
  const picked = options.find(o => o.key === place.picked)?.key ?? null
  const shown = picked ? options.filter(o => o.key === picked) : options
  const zipStates = unique(place.seats.map(s => s.state))
  const stateOf = (key: string) => key.slice(0, key.indexOf('-'))
  const states = picked ? [stateOf(picked)] : zipStates

  const cards: HomeCard[] = []
  for (const state of states.filter(s => !STATES_WITHOUT_SENATORS.has(s))) {
    const senators = latest.officials.filter(o => o.chamber === 'upper' && o.state === state)
    for (const o of senators) cards.push({ kind: 'official', key: o.slug, office: memberOffice(o), official: o, possible: 1 })
    for (let n = senators.length; n < SENATORS_PER_STATE; n++) {
      const key = `${state}-senate-${n}`
      cards.push({ kind: 'empty', key, seat: { key, office: memberOffice({ chamber: 'upper', state, district: null }), reason: NO_ONE_ON_FILE } })
    }
  }
  for (const { key } of shown) {
    const seat = latest.districts.find(d => seatKey(d) === key)!
    const office = memberOffice({ chamber: 'lower', ...seat })
    const official = latest.officials.find(o => o.chamber === 'lower' && o.state === seat.state && o.district === seat.district)
    if (official) cards.push({ kind: 'official', key: official.slug, office, official, possible: shown.length })
    else cards.push({ kind: 'empty', key, seat: { key, office, reason: NO_ONE_ON_FILE } })
  }
  for (const state of states.filter(s => !latest.districts.some(d => d.state === s))) {
    const key = `${state}-house`
    cards.push({ kind: 'empty', key, seat: { key, office: `U.S. Representative, ${stateName(state)}`, reason: newMapReason(state) } })
  }

  return {
    options: options.length > 1 ? options : [],
    picked,
    states: zipStates,
    cards,
    notes: states.filter(s => STATES_WITHOUT_SENATORS.has(s)).map(noSenatorsNote)
  }
}

/** "74% of its land". A sliver reads as under 1%, never as 0%. */
export function shareLabel(share: number | null): string {
  if (share === null) return 'Share unavailable'
  const pct = Math.round(share * 100)
  return pct < 1 ? 'Under 1% of its land' : `${pct}% of its land`
}
