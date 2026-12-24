/** Answers of the admin API (server/api/admin), from the admin_* functions in the database. */

export interface AdminIdentity {
  display_name: string
  role: 'maintainer' | 'reviewer'
}

export interface AdminList<T> {
  total: number
  rows: T[]
}

export interface QueueCount {
  waiting: number
  oldest: string | null
}

export interface AdminOverview {
  suggestions: QueueCount
  records: QueueCount
  matches: QueueCount
  reports: QueueCount
  positions: QueueCount
}

interface Reviewed {
  status: string
  review_note: string | null
  reviewed_by: string | null
}

export interface AdminSuggestion extends Reviewed {
  id: string
  kind: string
  page_url: string | null
  source_url: string | null
  message: string | null
  contact_email: string | null
  created_at: string
  reviewed_at: string | null
  /** For a suggested position: who holds it, on what, as the reader gave it. */
  holder_name: string | null
  holder_path: string | null
  stance: 'supports' | 'opposes' | null
  policy: string | null
  bill_url: string | null
  issue: string | null
  /** An issue that is not in the list, in the reader's words. */
  issue_other: string | null
}

export interface AdminLinkDoubt extends Reviewed {
  id: string
  scheme: string
  value: string
  reason: 'party_differs' | 'listed_on_thin_evidence'
  note: string
  as_of: string
  reviewed_on: string | null
  person: { slug: string, name: string }
  other_ids: string[]
  terms: { chamber: 'lower' | 'upper', state: string, district: string | null, party: string | null, start: string, end: string | null }[]
  candidacies: { chamber: 'lower' | 'upper', state: string, district: string | null, office_slug: string, year: number, party: string | null }[]
}

export interface AdminDonorRecord {
  name: string
  employer: string | null
  occupation: string | null
  city: string | null
  state: string | null
  aliases: { name: string, employer: string | null, city: string | null }[]
  /** What the record gave, each kind of money on its own. Null when it gave nothing on file. */
  giving: {
    direct: number
    direct_count: number
    earmarked: number
    earmarked_count: number
    jfc: number
    jfc_count: number
    recipients: number
    first_on: string | null
    last_on: string | null
    as_of: string
    filing_id: string
  } | null
}

export interface AdminDonorMatch extends Reviewed {
  id: number
  method: 'rule' | 'admin'
  confidence: number
  evidence: { score?: number, held?: string, parts?: { rule: string, weight: number, detail?: string }[] }
  created_at: string
  reviewed_at: string | null
  a: AdminDonorRecord
  b: AdminDonorRecord
  reports: { id: string, message: string, contact_email: string | null, page_url: string | null, created_at: string }[]
}

export type PositionKind = 'tag' | 'bill_summary' | 'stated_reason'

export interface AdminPosition {
  kind: PositionKind
  id: string
  created_at: string
  status: string
  issue: string | null
  bill: { title: string, type: string, number: number, source_url: string } | null
  holder: { name: string, path: string | null } | null
  stance: 'supports' | 'opposes' | null
  policy: string | null
  excerpt: string | null
  locator: string | null
  evidence_date: string | null
  verification_status: string | null
  last_verified_at: string | null
  does_line: string | null
  cost_line: string | null
  quote: string | null
  sources: { url: string, kind: string, publisher: string | null, title: string | null, archived_at: string | null }[]
  /** Every source has an archived copy. */
  can_approve: boolean
  history: { event: string, actor_kind: string, actor_name: string | null, notes: string | null, created_at: string }[]
}

export interface AdminActivity {
  queue: 'suggestions' | 'records' | 'matches' | 'reports' | 'positions'
  id: number
  label: string | null
  from: string | null
  to: string
  note: string | null
  actor: string
  created_at: string
}
