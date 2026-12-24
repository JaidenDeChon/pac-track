/** Kinds of suggestion a reader can send from /suggest (public.suggestions.kind). */
export type SuggestionKind = 'tag' | 'error' | 'bad_merge' | 'wrong_person' | 'logo' | 'response'

/** Kinds that report something, as opposed to suggesting a position. */
export type ReportKind = Exclude<SuggestionKind, 'tag'>

export type Stance = 'supports' | 'opposes'

/** A record picked from search as the holder of a position: a person, or a donor or committee by its donor page. */
export interface HolderRef {
  type: 'person' | 'donor'
  slug: string
}

/** A bill picked from search. */
export interface BillRef {
  jurisdiction: string
  session: string
  slug: string
}

/** What public.submit_suggestion takes. Fields that do not apply to the kind are null. */
export interface Suggestion {
  kind: SuggestionKind
  message: string | null
  /** A path on this site, or a full address. */
  page_url: string | null
  source_url: string | null
  contact_email: string | null
  holder_name: string | null
  holder: HolderRef | null
  stance: Stance | null
  /** The bill or policy, as typed or picked. */
  policy: string | null
  bill: BillRef | null
  issue_slug: string | null
  /** An issue that is not in the list, in the reader's words. */
  issue_other: string | null
}

export type SuggestionField = 'kind' | 'holder_name' | 'stance' | 'policy' | 'issue_slug' | 'issue_other'
  | 'page_url' | 'message' | 'source_url' | 'contact_email'

export type SuggestionErrors = Partial<Record<SuggestionField, string>>
