// Person names as FEC files spell them: "LAST, FIRST MIDDLE SUFFIX", in capitals.

export interface PersonName {
  /** "First Middle Last" plus ", Jr." when there is a suffix. */
  fullName: string
  firstName: string | null
  /** Middle names and initials, space-separated. */
  middleName: string | null
  lastName: string
  suffix: string | null
  /** A name given in quotes or parentheses, e.g. ROBERT E "BUD" -> Bud. */
  nickname: string | null
}

const SUFFIXES: Record<string, string> = {
  'JR': 'Jr.', 'SR': 'Sr.', 'II': 'II', 'III': 'III', 'IV': 'IV', '2ND': 'II', '3RD': 'III', '4TH': 'IV'
}

// Honorifics and ranks filers add before or after the given names. Stripped only
// from the ends of the given names, and never when nothing else would be left.
const TITLES = new Set([
  'MR', 'MRS', 'MS', 'MISS', 'DR', 'HON', 'HONORABLE', 'REV', 'REVEREND', 'PROF', 'REP', 'SEN',
  'MX', 'SIR', 'JUDGE', 'GEN', 'COL', 'MAJ', 'CAPT', 'LT', 'SGT', 'CMDR', 'COMMANDER', 'PHD', 'MD', 'OD', 'ESQ', 'DDS', 'CPA'
])

// "Mac" names written MacX. Other names starting with Mac (Mack, Macias, Machado) stay as one word.
const MAC_NAMES = new Set([
  'MACARTHUR', 'MACAULAY', 'MACDONALD', 'MACDOUGALL', 'MACFARLANE', 'MACGREGOR', 'MACINNIS', 'MACINTOSH',
  'MACINTYRE', 'MACKAY', 'MACKENZIE', 'MACKINNON', 'MACLEAN', 'MACLEOD', 'MACMILLAN', 'MACNEIL', 'MACPHERSON',
  'MACQUEEN', 'MACRAE'
])

const bare = (token: string) => token.replace(/\.+$/, '').toUpperCase()
const suffixOf = (token: string) => SUFFIXES[bare(token)] ?? null
const isTitle = (token: string) => TITLES.has(bare(token))
// Honorifics that are never given names, dropped wherever they appear.
const HONORIFICS = new Set(['MR', 'MRS', 'MS', 'MISS', 'MX', 'DR', 'HON', 'HONORABLE', 'REV', 'REVEREND', 'PHD', 'ESQ'])

/** One capitalized word part (no hyphens): MCGUIRE -> McGuire, O'NEIL -> O'Neil. */
function capPart(part: string): string {
  if (!part) return part
  const upper = part.toUpperCase()
  if (/^[A-Z]'[A-Z]/.test(upper)) return `${upper[0]}'${capPart(part.slice(2))}`
  if (/^MC[A-Z]{2,}/.test(upper)) return `Mc${capPart(part.slice(2))}`
  if (MAC_NAMES.has(upper.replace(/[^A-Z]/g, ''))) return `Mac${capPart(part.slice(3))}`
  return upper[0] + part.slice(1).toLowerCase()
}

/** Readable case for one word: ADAMS-FALCONER -> Adams-Falconer. Roman numerals stay capitals. */
export function capitalize(word: string): string {
  // Roman numerals and initials (R.E.) stay in capitals.
  if (/^(II|III|IV)$/i.test(word) || /^([A-Z]\.)+[A-Z]?$/i.test(word)) return word.toUpperCase()
  return word.split('-').map(capPart).join('-')
}

/** Words of a name part. Stray symbols (*JOHN) and N/A are dropped. */
const words = (text: string) => text.split(/[\s,]+/)
  .map(w => w.replace(/[^\p{L}\d.'’-]/gu, '').replace(/^[.'’-]+/, ''))
  .filter(w => w && !/^N\/?A$/i.test(w))

/** FEC files are Latin-1, but some names arrive as UTF-8 bytes: CARRIÃ\x89 -> CARRIÉ. */
export function utf8InLatin1(text: string): string {
  if (!/[\u00C2-\u00F4][\u0080-\u00BF]/.test(text)) return text
  const decoded = Buffer.from(text, 'latin1').toString('utf8')
  return decoded.includes('\uFFFD') ? text : decoded
}

/**
 * Parses an FEC name such as `CARL, JERRY LEE, JR` or `CRAMER, ROBERT E "BUD" JR`.
 * Honorifics (MR., DR., HON.) are dropped, a suffix is moved out of either part,
 * and a quoted or parenthesized name becomes the nickname.
 */
export function parseFecName(raw: string): PersonName {
  const text = utf8InLatin1(raw).replace(/\s+/g, ' ').trim()
  const comma = text.indexOf(',')
  let lastPart = comma >= 0 ? text.slice(0, comma) : ''
  let givenPart = comma >= 0 ? text.slice(comma + 1) : text

  // A name in quotes or parentheses among the given names is a nickname:
  // ROBERT E "BUD", CYNTHIA (CINDE), VALDEZ 'VAL'. In the last name it is usually
  // another surname, e.g. CASGRAUX (MOORE), and is dropped.
  let nickname: string | null = null
  givenPart = givenPart.replace(/"([^"]+)"|\(([^)]+)\)|“([^”]+)”|(?<=^|\s)'([^']+)'(?=\s|$)/g, (_, a, b, c, d) => {
    nickname ??= (a ?? b ?? c ?? d).trim()
    return ' '
  })
  // An opening quote or parenthesis with no close (a truncated field) ends the name.
  givenPart = givenPart.replace(/["(“].*$/, ' ')
  lastPart = lastPart.replace(/"[^"]*"|\([^)]*\)/g, ' ')

  let lastWords: string[]
  // Tokens with digits (phone numbers typed into the name field) are dropped, except 2ND, 3RD.
  let given = words(givenPart).filter(w => !/\d/.test(w) || suffixOf(w))
  if (comma >= 0) {
    lastWords = words(lastPart)
  } else {
    // No comma: assume "FIRST MIDDLE LAST".
    const all = given
    let end = all.length
    while (end > 1 && (suffixOf(all[end - 1]!) || isTitle(all[end - 1]!))) end--
    lastWords = [all[end - 1] ?? text, ...all.slice(end)]
    given = all.slice(0, end - 1)
  }
  if (!lastWords.length) lastWords = [text]

  let suffix: string | null = null
  // A suffix written with the last name: "SMITH JR, JOHN".
  while (lastWords.length > 1 && suffixOf(lastWords[lastWords.length - 1]!)) {
    suffix ??= suffixOf(lastWords.pop()!)
  }
  while (lastWords.length > 1 && isTitle(lastWords[lastWords.length - 1]!)) lastWords.pop()

  given = given.filter((w, i) => i === 0 || !HONORIFICS.has(bare(w)))
  // Strip titles and suffixes from both ends of the given names.
  for (let changed = true; changed;) {
    changed = false
    const tail = given[given.length - 1]
    if (tail && given.length > 1 && suffixOf(tail)) {
      suffix ??= suffixOf(tail)
      given.pop()
      changed = true
    } else if (tail && given.length > 1 && isTitle(tail)) {
      given.pop()
      changed = true
    }
    const head = given[0]
    if (head && given.length > 1 && isTitle(head)) {
      given.shift()
      changed = true
    }
  }
  if (given.length === 1 && suffixOf(given[0]!)) suffix ??= suffixOf(given.shift()!)
  if (given.length === 1 && isTitle(given[0]!)) given.shift()

  const lastName = lastWords.map(capitalize).join(' ')
  let nick = nickname ? words(nickname).map(capitalize).join(' ') : null
  // Only a quoted name, e.g. HOGGATT, "HOLDEN": that is the first name.
  const firstName = given[0] ? capitalize(given[0]) : nick
  if (!given[0]) nick = null
  const middle = given.slice(1).map(capitalize)
  const middleName = middle.length ? middle.join(' ') : null

  return {
    fullName: [firstName, middleName, lastName].filter(Boolean).join(' ') + (suffix ? `, ${suffix}` : ''),
    firstName,
    middleName,
    lastName,
    suffix,
    nickname: nick && nick !== firstName ? nick : null
  }
}
