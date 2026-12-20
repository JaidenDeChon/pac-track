// Donor entity resolution, second pass: scores pairs of individual donor
// records that the exact key (lib/donor-key.ts) kept apart, e.g. one person
// filed under two ZIP codes, or as "SMITH, J" and "SMITH, JOHN A". Pure
// functions, so the rules are tested without a database; the job is
// jobs/donor-resolution.ts.
//
// The score is a sum of plain weights, so every match can be explained from
// its evidence. Rules:
//
// 1. Candidates. Two records are compared only when they are individuals with
//    the same state and the same last name (spacing, hyphens and apostrophes
//    ignored). ZIP codes are not stored outside the hashed key, so the city is
//    the place evidence.
// 2. Hard conflicts mean "not the same person", whatever else agrees: first
//    names that are neither equal, a known nickname of each other, nor an
//    initial of the other; middle initials that differ; suffixes that differ
//    (JR and SR are father and son).
// 3. First name: equal 0.55, nickname (BOB and ROBERT) 0.45, initial only 0.30.
// 4. Middle name: same initial +0.10; one missing adds nothing.
//    Suffix: same +0.05; on one record only -0.25 (often a parent and child).
// 5. Same city +0.20.
// 6. Employer, compared without corporate endings (ACME INC = ACME): a shared
//    employer +0.20; shared only as RETIRED, SELF-EMPLOYED and the like +0.05;
//    both name employers and none is shared -0.10 (jobs change, so it is no
//    conflict). Same occupation, other than those placeholders, +0.05.
// 7. Gave to the same recipient +0.10.
// 8. Common names: when 4 or more records in the state share the first and
//    last name, -0.10.
// 9. Thresholds: 0.90 or more is merged; 0.70 to 0.90 waits for an admin.
//    Below 0.70 nothing is recorded. The score is capped at 0.99; only an
//    admin's own match has confidence 1.
//
// Example: "SMITH, JOHN" at ACME in Phoenix and "SMITH, J" at ACME INC in
// Phoenix score 0.30 + 0.20 + 0.20 = 0.70, a proposal for review.
import { employerKey } from './donor-key.ts'
import { parseFecName } from './names.ts'

export const RULES_VERSION = 1
export const AUTO_MERGE = 0.9
export const REVIEW = 0.7
export const COMMON_NAME = 4
/** A group of merged records larger than this is held for review: a sign of a common name. */
export const MAX_GROUP = 25

export interface DonorRecord {
  id: string
  /** Lowercase state code. */
  state: string
  /** The donor's name as filed, "LAST, FIRST MIDDLE". */
  name: string
  /** Employers on the record and its aliases, as filed. */
  employers: string[]
  occupations: string[]
  cities: string[]
  /** People the donor gave to (recipient_donor_totals.person_id). */
  recipients: string[]
}

export interface Features {
  id: string
  state: string
  last: string
  first: string
  /** Other first names the record is known by: a filed nickname. */
  firstAlts: string[]
  middle: string | null
  suffix: string | null
  employers: Set<string>
  occupations: Set<string>
  cities: Set<string>
  recipients: Set<string>
}

export interface Evidence {
  rules: number
  score: number
  parts: Array<{ rule: string, weight: number, detail?: string }>
}

const upper = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toUpperCase()
const letters = (s: string) => upper(s).replace(/[^A-Z]/g, '')

// Given names and the short forms filers use for them. Two names match when
// one group holds both; PAT matches PATRICIA and PATRICK, which do not match
// each other.
const NICKNAME_GROUPS = [
  'ABIGAIL ABBY ABBIE', 'ALBERT AL BERT', 'ALEXANDER ALEX AL XANDER', 'ALEXANDRA ALEX SANDRA SANDY', 'ALFRED AL ALFIE',
  'ALLISON ALLIE', 'ANDREW ANDY DREW', 'ANTHONY TONY', 'BARBARA BARB BARBIE', 'BENJAMIN BEN BENNY',
  'CATHERINE CATHY KATE KATIE', 'CHARLES CHARLIE CHUCK CHAS', 'CHRISTINA CHRIS TINA', 'CHRISTINE CHRIS TINA',
  'CHRISTOPHER CHRIS', 'CYNTHIA CINDY', 'DANIEL DAN DANNY', 'DAVID DAVE DAVEY', 'DEBORAH DEB DEBBIE',
  'DEBRA DEB DEBBIE', 'DONALD DON DONNIE', 'DOROTHY DOT DOTTIE', 'DOUGLAS DOUG', 'EDWARD ED EDDIE TED NED',
  'EDWIN ED', 'ELIZABETH LIZ BETH BETSY BETTY ELIZA LIZZIE', 'EUGENE GENE', 'FRANCIS FRANK', 'FRANKLIN FRANK',
  'FREDERICK FRED FREDDIE', 'GERALD JERRY', 'GREGORY GREG', 'HAROLD HAL HARRY', 'HENRY HANK HARRY',
  'JACQUELINE JACKIE', 'JAMES JIM JIMMY JAMIE', 'JEFFREY JEFF', 'JENNIFER JEN JENNY', 'JOHN JACK JOHNNY JON',
  'JONATHAN JON', 'JOSEPH JOE JOEY', 'JOSHUA JOSH', 'JUDITH JUDY', 'KATHERINE KATHY KATE KATIE KAT',
  'KATHRYN KATHY KATE KATIE', 'KENNETH KEN KENNY', 'LAWRENCE LARRY', 'LAURENCE LARRY', 'LEONARD LEN LENNY LEO',
  'MARGARET MAGGIE PEGGY MEG MARGE', 'MATTHEW MATT', 'MICHAEL MIKE MICK MICKEY', 'MITCHELL MITCH', 'NANCY NAN',
  'NATHANIEL NATE NAT', 'NATHAN NATE', 'NICHOLAS NICK', 'PATRICIA PAT PATTY TRISH', 'PATRICK PAT',
  'PETER PETE', 'PHILIP PHIL', 'PHILLIP PHIL', 'RAYMOND RAY', 'REBECCA BECKY BECCA', 'RICHARD RICK DICK RICH RICKY',
  'ROBERT BOB BOBBY ROB ROBBIE BERT', 'RONALD RON RONNIE', 'RUSSELL RUSS', 'SAMUEL SAM SAMMY', 'SAMANTHA SAM',
  'STANLEY STAN', 'STEPHEN STEVE', 'STEVEN STEVE', 'SUSAN SUE SUSIE', 'THEODORE TED TEDDY THEO', 'THOMAS TOM TOMMY',
  'TIMOTHY TIM', 'VICTORIA VICKY TORI', 'VINCENT VINCE', 'VIRGINIA GINNY', 'WALTER WALT', 'WESLEY WES',
  'WILLIAM BILL BILLY WILL WILLIE', 'ZACHARY ZACH ZACK'
].map(g => new Set(g.split(' ')))

export function nicknames(a: string, b: string): boolean {
  return a !== b && NICKNAME_GROUPS.some(g => g.has(a) && g.has(b))
}

// Employers and occupations that say nothing about who the person is.
const PLACEHOLDERS = new Set([
  '', 'RETIRED', 'SELF-EMPLOYED', 'NOT EMPLOYED', 'NONE', 'UNEMPLOYED', 'HOMEMAKER', 'INFORMATION REQUESTED',
  'STUDENT', 'REQUESTED', 'N A', 'NOT APPLICABLE', 'SELF'
])

// Corporate endings dropped before employers are compared.
const CORPORATE = new Set(['INC', 'INCORPORATED', 'LLC', 'LLP', 'LP', 'LTD', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'PC', 'PLLC', 'PA', 'GROUP', 'THE'])

/** "The Acme Co., Inc." -> "ACME"; placeholders keep their employerKey form. */
export function employerMatchKey(employer: string | null): string {
  const key = employerKey(employer)
  if (PLACEHOLDERS.has(key)) return key
  const words = key.replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  while (words.length > 1 && CORPORATE.has(words[words.length - 1]!)) words.pop()
  while (words.length > 1 && words[0] === 'THE') words.shift()
  return words.join(' ')
}

/** "St. Louis" -> "SAINT LOUIS", "Ft Myers" -> "FORT MYERS". */
export function cityKey(city: string | null): string {
  const words = upper(city ?? '').replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean)
  const long: Record<string, string> = { ST: 'SAINT', STE: 'SAINTE', FT: 'FORT', MT: 'MOUNT', N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST' }
  return words.map(w => long[w] ?? w).join(' ')
}

function occupationKey(occupation: string | null): string {
  return upper(occupation ?? '').replace(/[.,]/g, '').replace(/\s+/g, ' ').trim()
}

/** Features of one record, or null when it has no usable first and last name. */
export function features(r: DonorRecord): Features | null {
  const name = parseFecName(r.name)
  const last = letters(name.lastName)
  const given = (name.firstName ?? '').replace(/\.+$/, '')
  const first = letters(given)
  if (!last || !first) return null
  const middle = name.middleName ? letters(name.middleName.split(' ')[0]!) || null : null
  const nickname = name.nickname ? letters(name.nickname) : ''
  return {
    id: r.id,
    state: r.state,
    last,
    first,
    firstAlts: nickname && nickname !== first ? [nickname] : [],
    middle,
    suffix: name.suffix,
    employers: new Set(r.employers.map(employerMatchKey)),
    occupations: new Set(r.occupations.map(occupationKey)),
    cities: new Set(r.cities.map(cityKey).filter(Boolean)),
    recipients: new Set(r.recipients)
  }
}

/** How two first names relate: equal, nickname, initial, or a conflict. */
export function firstNames(a: Features, b: Features): 'exact' | 'nickname' | 'initial' | 'conflict' {
  const as = [a.first, ...a.firstAlts]
  const bs = [b.first, ...b.firstAlts]
  let best: 'exact' | 'nickname' | 'initial' | 'conflict' = 'conflict'
  for (const x of as) {
    for (const y of bs) {
      if (x === y && x.length > 1) return 'exact'
      if (nicknames(x, y)) best = 'nickname'
      else if (best === 'conflict' && (x.length === 1 || y.length === 1) && x[0] === y[0]) best = 'initial'
    }
  }
  return best
}

/** A reason the two records cannot be one person, or null. */
export function conflict(a: Features, b: Features): string | null {
  if (a.state !== b.state) return 'state'
  if (a.last !== b.last) return 'last name'
  if (firstNames(a, b) === 'conflict') return 'first name'
  if (a.middle && b.middle && a.middle[0] !== b.middle[0]) return 'middle name'
  if (a.suffix && b.suffix && a.suffix !== b.suffix) return 'suffix'
  return null
}

const FIRST_WEIGHT = { exact: 0.55, nickname: 0.45, initial: 0.3 } as const

const shared = (a: Set<string>, b: Set<string>) => [...a].filter(x => b.has(x))

/**
 * Scores a pair (rules 3-9). `commonName` says whether rule 8 applies. Null
 * when the records conflict (rule 2).
 */
export function score(a: Features, b: Features, commonName = false): Evidence | null {
  if (conflict(a, b)) return null
  const parts: Evidence['parts'] = []
  const first = firstNames(a, b) as keyof typeof FIRST_WEIGHT
  parts.push({ rule: `first name ${first}`, weight: FIRST_WEIGHT[first], detail: `${a.first} / ${b.first}` })
  if (a.middle && b.middle) parts.push({ rule: 'same middle initial', weight: 0.1, detail: a.middle[0] })
  if (a.suffix && b.suffix) parts.push({ rule: 'same suffix', weight: 0.05, detail: a.suffix })
  else if (a.suffix || b.suffix) parts.push({ rule: 'suffix on one record only', weight: -0.25, detail: a.suffix ?? b.suffix! })

  const cities = shared(a.cities, b.cities)
  if (cities.length) parts.push({ rule: 'same city', weight: 0.2, detail: cities[0] })

  const employers = shared(a.employers, b.employers)
  const specific = employers.filter(e => !PLACEHOLDERS.has(e))
  const aSpecific = [...a.employers].some(e => !PLACEHOLDERS.has(e))
  const bSpecific = [...b.employers].some(e => !PLACEHOLDERS.has(e))
  if (specific.length) parts.push({ rule: 'same employer', weight: 0.2, detail: specific[0] })
  else if (employers.some(e => e !== '')) parts.push({ rule: 'same employer placeholder', weight: 0.05, detail: employers.find(e => e !== '') })
  else if (aSpecific && bSpecific) parts.push({ rule: 'different employers', weight: -0.1 })

  const occupation = shared(a.occupations, b.occupations).find(o => !PLACEHOLDERS.has(o))
  if (occupation) parts.push({ rule: 'same occupation', weight: 0.05, detail: occupation })
  if (shared(a.recipients, b.recipients).length) parts.push({ rule: 'same recipient', weight: 0.1 })
  if (commonName) parts.push({ rule: 'common name in state', weight: -0.1 })

  const sum = parts.reduce((s, p) => s + p.weight, 0)
  const value = Math.round(Math.min(0.99, Math.max(0, sum)) * 1000) / 1000
  return { rules: RULES_VERSION, score: value, parts }
}

export interface ScoredPair {
  a: string
  b: string
  evidence: Evidence
}

/**
 * Every pair scoring REVIEW or more among the records, with donor_a < donor_b
 * (rule 1 blocking by state and last name; rule 8 counted per block).
 */
export function scorePairs(records: Features[]): ScoredPair[] {
  const blocks = new Map<string, Features[]>()
  for (const r of records) {
    const key = `${r.state}|${r.last}`
    const block = blocks.get(key)
    if (block) block.push(r)
    else blocks.set(key, [r])
  }
  const pairs: ScoredPair[] = []
  for (const block of blocks.values()) {
    if (block.length < 2) continue
    const firstCounts = new Map<string, number>()
    for (const r of block) if (r.first.length > 1) firstCounts.set(r.first, (firstCounts.get(r.first) ?? 0) + 1)
    for (let i = 0; i < block.length; i++) {
      for (let j = i + 1; j < block.length; j++) {
        const x = block[i]!
        const y = block[j]!
        const common = x.first === y.first && (firstCounts.get(x.first) ?? 0) >= COMMON_NAME
        const evidence = score(x, y, common)
        if (!evidence || evidence.score < REVIEW) continue
        const [a, b] = x.id < y.id ? [x.id, y.id] : [y.id, x.id]
        pairs.push({ a, b, evidence })
      }
    }
  }
  return pairs
}

export type MatchStatus = 'proposed' | 'active' | 'rejected' | 'reverted' | 'withdrawn'

export interface ExistingMatch {
  id: string
  a: string
  b: string
  status: MatchStatus
  confidence: number
  /** An admin decided it; the rules never change its status. */
  decided: boolean
}

export interface Decision {
  a: string
  b: string
  /** Set for a match already stored. */
  id?: string
  status: MatchStatus
  confidence: number
  /** Undefined keeps the stored evidence (a match the rules no longer score). */
  evidence?: Evidence & { held?: string }
}

/** Union-find over records, with each group's members kept for conflict checks. */
class Groups {
  private parent = new Map<string, string>()
  private members = new Map<string, string[]>()

  find(x: string): string {
    let p = this.parent.get(x) ?? x
    while (p !== (this.parent.get(p) ?? p)) p = this.parent.get(p) ?? p
    if (p !== x) this.parent.set(x, p)
    return p
  }

  group(x: string): string[] {
    return this.members.get(this.find(x)) ?? [x]
  }

  union(x: string, y: string): void {
    const rx = this.find(x)
    const ry = this.find(y)
    if (rx === ry) return
    const merged = [...this.group(rx), ...this.group(ry)]
    this.parent.set(ry, rx)
    this.members.set(rx, merged)
    this.members.delete(ry)
  }
}

/**
 * Decides each pair's status for this run (rule 9). Matches an admin decided
 * keep their status; their score and evidence are refreshed. A pair scoring
 * AUTO_MERGE is merged unless joining the two groups would put two records
 * that conflict in one group, or make a group larger than MAX_GROUP; then it
 * waits for review. Stored rule matches the rules no longer support are
 * reverted (if active) or withdrawn (if proposed).
 */
export function decide(pairs: ScoredPair[], existing: ExistingMatch[], byId: Map<string, Features>): Decision[] {
  const key = (a: string, b: string) => `${a}|${b}`
  const stored = new Map(existing.map(m => [key(m.a, m.b), m]))
  const groups = new Groups()
  // Admin-decided merges first: they hold whatever the rules say.
  for (const m of existing) if (m.decided && m.status === 'active') groups.union(m.a, m.b)

  const decisions: Decision[] = []
  const seen = new Set<string>()
  const sorted = [...pairs].sort((x, y) => y.evidence.score - x.evidence.score || key(x.a, x.b).localeCompare(key(y.a, y.b)))
  for (const p of sorted) {
    const k = key(p.a, p.b)
    seen.add(k)
    const old = stored.get(k)
    const confidence = p.evidence.score
    if (old?.decided) {
      decisions.push({ a: p.a, b: p.b, id: old.id, status: old.status, confidence, evidence: p.evidence })
      continue
    }
    let status: MatchStatus = 'proposed'
    let held: string | undefined
    if (confidence >= AUTO_MERGE) {
      held = groupProblem(groups, p.a, p.b, byId)
      if (!held) {
        status = 'active'
        groups.union(p.a, p.b)
      }
    }
    decisions.push({ a: p.a, b: p.b, id: old?.id, status, confidence, evidence: held ? { ...p.evidence, held } : p.evidence })
  }

  for (const m of existing) {
    if (m.decided || seen.has(key(m.a, m.b))) continue
    const status: MatchStatus = m.status === 'active' ? 'reverted' : m.status === 'proposed' ? 'withdrawn' : m.status
    if (status !== m.status) decisions.push({ a: m.a, b: m.b, id: m.id, status, confidence: m.confidence })
  }
  return decisions
}

function groupProblem(groups: Groups, a: string, b: string, byId: Map<string, Features>): string | undefined {
  if (groups.find(a) === groups.find(b)) return undefined
  const ga = groups.group(a)
  const gb = groups.group(b)
  if (ga.length + gb.length > MAX_GROUP) return `group would hold more than ${MAX_GROUP} records`
  for (const x of ga) {
    for (const y of gb) {
      const fx = byId.get(x)
      const fy = byId.get(y)
      if (!fx || !fy) continue
      const reason = conflict(fx, fy)
      if (reason) return `conflicts with another merged record (${reason})`
    }
  }
  return undefined
}
