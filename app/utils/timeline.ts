/**
 * Pure helpers behind `TimelineList` and `TimelineChronometer`, ported from the UAP Gerb
 * Knowledge Base timeline (app/utils/timeline.ts there) and adapted to dated records:
 * positions are days, not years, the axis ticks are weeks and months, and the eras become
 * phases (dated spans, such as "In the Senate"). No DOM, no Vue; unit-tested in
 * test/timeline.test.ts.
 *
 * Everything renders from data (events and phases), so whatever builds them (the nightly ingest,
 * a research job) decides what a timeline shows without any change to the components.
 */

/** One dated step on a timeline. Pages map their own records to this shape. */
export interface TimelineEvent {
  /** ISO date, YYYY-MM-DD. */
  date: string
  title: string
  summary?: string
  /** Grouping shown on filters and as the card's label, e.g. "Senate", "House", "President". */
  category?: string
  /** "major" steps set the pace: bigger tick, filled node, bolder card. */
  significance?: 'major' | 'notable' | 'minor'
  /** Force this event into the phase with this id when its date alone is ambiguous. */
  phase?: string
}

/** A labelled span of dates, such as the time a bill spent in one chamber. */
export interface TimelinePhase {
  id: string
  label: string
  /** ISO date the phase starts. */
  from: string
  /** Inclusive ISO end date; omit for "to the last event". */
  to?: string
  summary?: string
}

const DAY = 86_400_000

/** Days since 1970-01-01 for an ISO date (YYYY-MM-DD), or null when it does not parse. */
export function dayOf(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  if (!m) return null
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(t) ? null : Math.round(t / DAY)
}

/** ISO date for a day number. */
export function isoOfDay(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10)
}

/**
 * Stable chronological sort: by date, undated last, authored order as the tiebreaker so
 * same-day entries never reshuffle. Returns a new array.
 */
export function sortEvents<T extends { date: string }>(events: T[]): T[] {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => {
      const ad = dayOf(a.event.date) ?? Number.POSITIVE_INFINITY
      const bd = dayOf(b.event.date) ?? Number.POSITIVE_INFINITY
      return ad === bd ? a.index - b.index : ad - bd
    })
    .map(({ event }) => event)
}

export interface TimeScale {
  /** First day on the axis (the first of the earliest event's month). */
  min: number
  /** Last day on the axis (the first of the month after the latest event). */
  max: number
  /** 0–100, where a day lands along the axis. Clamped. */
  pct: (day: number) => number
}

function monthStart(day: number): number {
  const d = new Date(day * DAY)
  return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY)
}

function nextMonthStart(day: number): number {
  const d = new Date(day * DAY)
  return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY)
}

/**
 * The axis runs from the first of the earliest event's month to the first of the month after
 * the latest, so the edge ticks read as whole months. No dated events still gives a usable
 * one-month window.
 */
export function timeScale(events: Array<{ date: string }>, phases: TimelinePhase[] = []): TimeScale {
  const days = events.map(e => dayOf(e.date)).filter((d): d is number => d !== null)
  for (const p of phases) {
    const from = dayOf(p.from)
    if (from !== null) days.push(from)
    const to = p.to ? dayOf(p.to) : null
    if (to !== null) days.push(to)
  }
  if (!days.length) return { min: 0, max: 30, pct: () => 0 }
  const min = monthStart(Math.min(...days))
  let max = nextMonthStart(Math.max(...days))
  if (max <= min) max = min + 30
  const span = max - min
  return { min, max, pct: (day: number) => Math.min(100, Math.max(0, ((day - min) / span) * 100)) }
}

export interface AxisTick {
  day: number
  pct: number
  /** First of a month: a taller tick with a label. */
  major: boolean
  label: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * A tick on each month's first day (labelled; the year shows on January and on the first tick)
 * and, when the axis spans under a year, a minor tick every seven days between them.
 */
export function axisTicks(scale: TimeScale): AxisTick[] {
  const out: AxisTick[] = []
  const weekly = scale.max - scale.min <= 366
  let first = true
  for (let m = scale.min; m <= scale.max; m = nextMonthStart(m)) {
    const d = new Date(m * DAY)
    const month = d.getUTCMonth()
    out.push({ day: m, pct: scale.pct(m), major: true, label: month === 0 || first ? `${MONTHS[month]} ${d.getUTCFullYear()}` : MONTHS[month]! })
    first = false
    if (!weekly) continue
    const end = Math.min(nextMonthStart(m), scale.max)
    for (let w = m + 7; w < end - 2; w += 7) out.push({ day: w, pct: scale.pct(w), major: false, label: '' })
  }
  return out
}

export interface PhaseBand extends TimelinePhase {
  pctFrom: number
  pctTo: number
}

/** Phases as proportional bands; an open-ended phase runs to the axis end. */
export function phaseBands(phases: TimelinePhase[], scale: TimeScale): PhaseBand[] {
  return [...phases]
    .sort((a, b) => (dayOf(a.from) ?? 0) - (dayOf(b.from) ?? 0))
    .map((p) => {
      const from = dayOf(p.from) ?? scale.min
      const to = p.to ? (dayOf(p.to) ?? scale.max) + 1 : scale.max
      return { ...p, pctFrom: scale.pct(from), pctTo: scale.pct(to) }
    })
}

/** The phase a day falls in: the last phase starting on or before it, unless that phase has ended. */
export function phaseOf(day: number | null, phases: TimelinePhase[]): TimelinePhase | null {
  if (day === null) return null
  let hit: TimelinePhase | null = null
  for (const p of [...phases].sort((a, b) => (dayOf(a.from) ?? 0) - (dayOf(b.from) ?? 0))) {
    if (day >= (dayOf(p.from) ?? Infinity)) hit = p
  }
  if (hit?.to && day > (dayOf(hit.to) ?? Infinity)) return null
  return hit
}

/**
 * Lane assignment so ticks for nearby dates stack instead of overprinting: a position within
 * `minGapPct` of the last tick in a lane moves up to the next free lane. One lane per input.
 */
export function assignLanes(positions: Array<number | null>, minGapPct: number): number[] {
  const laneLast: number[] = []
  return positions.map((pos) => {
    if (pos === null) return 0
    for (let lane = 0; ; lane++) {
      const last = laneLast[lane]
      if (last === undefined || pos - last >= minGapPct) {
        laneLast[lane] = pos
        return lane
      }
    }
  })
}

export type ChapterKind = 'phase' | 'before' | 'after' | 'month' | 'undated'

export interface Chapter<T extends TimelineEvent = TimelineEvent> {
  key: string
  kind: ChapterKind
  label: string
  from: string | null
  to: string | null
  summary?: string
  /** 1-based position among the phase chapters, for the "Part II of III" kicker. */
  ordinal: number
  events: T[]
}

/**
 * Group sorted events into reading chapters: one per phase (with "Before" and "After" chapters
 * around them and "Undated" last), or, with no phases, one per month. Only chapters that hold
 * at least one event are returned.
 */
export function chapterize<T extends TimelineEvent>(sorted: T[], phases: TimelinePhase[]): Chapter<T>[] {
  if (!phases.length) {
    const out: Chapter<T>[] = []
    let current: Chapter<T> | null = null
    for (const event of sorted) {
      const day = dayOf(event.date)
      const label = day === null
        ? 'Undated'
        : (() => {
            const d = new Date(day * DAY)
            return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
          })()
      if (!current || current.label !== label) {
        current = { key: label, kind: day === null ? 'undated' : 'month', label, from: null, to: null, ordinal: out.length + 1, events: [] }
        out.push(current)
      }
      current.events.push(event)
    }
    return out
  }

  const ordered = [...phases].sort((a, b) => (dayOf(a.from) ?? 0) - (dayOf(b.from) ?? 0))
  const byId = new Map(ordered.map(p => [p.id, p]))
  const first = ordered[0]!
  const last = ordered[ordered.length - 1]!
  const buckets = new Map<string, T[]>()
  const push = (key: string, event: T) => {
    const list = buckets.get(key)
    if (list) list.push(event)
    else buckets.set(key, [event])
  }

  for (const event of sorted) {
    const day = dayOf(event.date)
    let phase = (event.phase ? byId.get(event.phase) : undefined) ?? phaseOf(day, ordered)
    // A day in a gap between two closed phases reads under the phase it follows.
    if (!phase && day !== null && day >= (dayOf(first.from) ?? Infinity)) {
      const preceding = ordered.filter(p => (dayOf(p.from) ?? Infinity) <= day).at(-1)
      if (preceding && preceding !== last) phase = preceding
    }
    if (phase) push(phase.id, event)
    else if (day === null) push('__undated', event)
    else if (day < (dayOf(first.from) ?? Infinity)) push('__before', event)
    else push('__after', event)
  }

  const out: Chapter<T>[] = []
  const before = buckets.get('__before')
  if (before) out.push({ key: '__before', kind: 'before', label: `Before ${first.label}`, from: null, to: first.from, ordinal: 0, events: before })
  let ordinal = 0
  for (const p of ordered) {
    ordinal += 1
    const events = buckets.get(p.id)
    if (!events) continue
    out.push({ key: p.id, kind: 'phase', label: p.label, from: p.from, to: p.to ?? null, summary: p.summary, ordinal, events })
  }
  const after = buckets.get('__after')
  if (after) out.push({ key: '__after', kind: 'after', label: `After ${last.label}`, from: last.to ?? last.from, to: null, ordinal: 0, events: after })
  const undated = buckets.get('__undated')
  if (undated) out.push({ key: '__undated', kind: 'undated', label: 'Undated', from: null, to: null, ordinal: 0, events: undated })
  return out
}

/** Roman numerals for chapter kickers ("Part II of III"). */
export function roman(n: number): string {
  const table: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let rest = Math.max(0, Math.trunc(n))
  let out = ''
  for (const [v, s] of table) {
    while (rest >= v) {
      out += s
      rest -= v
    }
  }
  return out
}

/* -------------------------------------------------------- reading cursor -- */

export interface Cursor {
  /** Index of the last entry whose top sits at or above the reading line; -1 with no entries. */
  index: number
  /** 0–1, how far the reading line has travelled from that entry toward the next. */
  t: number
}

/**
 * Where the reader is: the last entry whose offset is at or above `y`, plus the fraction of the
 * way to the next entry, so the cursor glides across gaps instead of jumping. `offsets` ascend.
 */
export function cursorFor(y: number, offsets: number[]): Cursor {
  if (!offsets.length) return { index: -1, t: 0 }
  let lo = 0
  let hi = offsets.length - 1
  let index = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid]! <= y) {
      index = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  if (index < 0) return { index: 0, t: 0 }
  const here = offsets[index]!
  const next = offsets[index + 1]
  if (next === undefined || next <= here) return { index, t: 0 }
  return { index, t: Math.min(1, Math.max(0, (y - here) / (next - here))) }
}

/**
 * The inverse of the ruler's reading cursor: which entry a ruler position falls on, and how far
 * toward the next entry. `pcts` are the visible entries' ruler positions in reading order.
 */
export function positionForPct(pct: number, pcts: number[]): Cursor {
  if (!pcts.length) return { index: -1, t: 0 }
  if (pct <= pcts[0]!) return { index: 0, t: 0 }
  let index = 0
  for (let i = 0; i < pcts.length; i++) {
    if (pcts[i]! <= pct) index = i
    else break
  }
  const here = pcts[index]!
  const next = pcts[index + 1]
  if (next === undefined || next <= here) return { index, t: 0 }
  return { index, t: Math.min(1, Math.max(0, (pct - here) / (next - here))) }
}

/** Linear interpolation, clamped by t in [0, 1]. */
export function lerp(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t))
  return a + (b - a) * k
}
