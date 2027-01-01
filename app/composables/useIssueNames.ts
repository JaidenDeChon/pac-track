import type { Issue, IssueNamesRecord } from '~/utils/issues'
import { answeredRecord, emptyIssueNames, ISSUE_NAMES_KEY, officialName, parseIssueNames, renamedRecord, shouldAskAboutName } from '~/utils/issues'

/**
 * Readers' own names for issues, saved in the browser's local storage for now (no accounts yet).
 * The saved record is versioned so it can move into a reader's account once sign-in exists.
 * An issue a reader has not renamed goes by its official CRS name; a renamed one shows that name
 * underneath.
 */
export function useIssueNames() {
  const record = useState<IssueNamesRecord>('pt-issue-names', emptyIssueNames)
  const loaded = useState('pt-issue-names-loaded', () => false)

  function load() {
    try {
      record.value = parseIssueNames(localStorage.getItem(ISSUE_NAMES_KEY))
    } catch {
      // Storage can be unavailable (private mode, blocked site data). Official names stay in place.
    }
  }

  // The server draws every page with the official names, so the browser's first pass has to match; the reader's
  // own names take over once it is done.
  if (import.meta.client && !loaded.value) {
    loaded.value = true
    whenHydrated(load)
  }

  function persist(next: IssueNamesRecord) {
    record.value = parseIssueNames(JSON.stringify(next))
    try {
      localStorage.setItem(ISSUE_NAMES_KEY, JSON.stringify(record.value))
    } catch {
      // See above.
    }
  }

  /** The reader's name for the issue, or null when they have not renamed it. */
  const ownName = (slug: string) => record.value.names[slug]?.name ?? null
  const displayName = (issue: Issue) => ownName(issue.slug) ?? officialName(issue)

  /** Renames an issue for this reader. A blank name or the official name itself reverts it. */
  function rename(issue: Issue, name: string) {
    persist(renamedRecord(record.value, issue, name, new Date().toISOString()))
  }

  function revert(issue: Issue) {
    rename(issue, '')
  }

  /** True when this reader should be asked whether to use the system's recommended name. */
  const askAboutName = (issue: Issue) => shouldAskAboutName(record.value, issue)

  /** Records the reader's answer; "used" also switches their name to the recommended one. */
  function answerRecommended(issue: Issue, answer: 'used' | 'kept') {
    persist(answeredRecord(record.value, issue, answer, new Date().toISOString()))
  }

  return { ownName, displayName, rename, revert, askAboutName, answerRecommended }
}
