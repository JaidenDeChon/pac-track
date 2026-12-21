// Exact-match keys for individual donors and their employers. Each rule exists
// twice, in TypeScript and as a DuckDB SQL expression, so the bulk files can be
// keyed inside DuckDB; test/ingest/fec-contributions.test.ts checks both agree.
//
// This is the first pass of donor entity resolution: two records are the same
// donor only when their normalized name and 5-digit ZIP match exactly. Employer
// is left out of the key because one person's employer is often spelled several
// ways across filings ("SELF", "SELF-EMPLOYED", "ACME INC", "ACME, INC."), which
// would split them; two people with the same full name in the same ZIP are the
// rarer error. Matching across keys, with confidence scores, is the second
// pass: lib/donor-match.ts and jobs/donor-resolution.ts.

// Courtesy titles some filers append ("SMITH, JANE MRS."). Suffixes such as JR,
// SR and III stay: they tell relatives apart.
const TITLES = 'MR|MRS|MS|MISS|DR'

/** "Smith-Jones, José  A. Mr." -> "SMITH JONES, JOSE A" */
export function nameKey(name: string | null): string {
  let s = (name ?? '').normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toUpperCase()
  s = s.replace(/-/g, ' ').replace(/[^A-Z0-9, ]/g, '').replace(/,/g, ' , ')
  const titles = new RegExp(` (${TITLES}) `, 'g')
  s = ` ${s} `.replace(titles, ' ').replace(titles, ' ')
  return s.replace(/ +/g, ' ').replace(/ , /g, ', ').replace(/ ,/g, ',').trim().replace(/^,+ ?|,+$/g, '').trim()
}

/** The same rule as nameKey, as a DuckDB expression over `col`. */
export function nameKeySql(col: string): string {
  let s = `upper(strip_accents(coalesce(${col}, '')))`
  s = `replace(regexp_replace(replace(${s}, '-', ' '), '[^A-Z0-9, ]', '', 'g'), ',', ' , ')`
  s = `regexp_replace(regexp_replace(' ' || ${s} || ' ', ' (${TITLES}) ', ' ', 'g'), ' (${TITLES}) ', ' ', 'g')`
  s = `trim(regexp_replace(trim(replace(replace(regexp_replace(${s}, ' +', ' ', 'g'), ' , ', ', '), ' ,', ',')), '^,+ ?|,+$', '', 'g'))`
  return s
}

/** First five digits of a ZIP code, or '' when there are fewer than five. */
export function zip5(zip: string | null): string {
  const digits = (zip ?? '').replace(/[^0-9]/g, '')
  return digits.length >= 5 ? digits.slice(0, 5) : ''
}

export function zip5Sql(col: string): string {
  return `(case when length(regexp_replace(coalesce(${col}, ''), '[^0-9]', '', 'g')) >= 5 then left(regexp_replace(${col}, '[^0-9]', '', 'g'), 5) else '' end)`
}

/** Donor key: normalized name and ZIP5, e.g. "SMITH, JANE A|85001". */
export function donorKey(name: string | null, zip: string | null): string {
  return `${nameKey(name)}|${zip5(zip)}`
}

export function donorKeySql(nameCol: string, zipCol: string): string {
  return `(${nameKeySql(nameCol)} || '|' || ${zip5Sql(zipCol)})`
}

/**
 * Employer as grouped for below-threshold totals: uppercase, no periods or
 * commas, single spaces. A few spellings that say the same thing are merged:
 * self-employment, and the "information requested" placeholders filers use when
 * a donor gave none. An empty string means the filing listed no employer.
 */
export function employerKey(employer: string | null): string {
  const e = (employer ?? '').normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toUpperCase()
    .replace(/[.,]/g, '').replace(/\s+/g, ' ').trim()
  if (['N/A', 'NA', 'NULL'].includes(e)) return ''
  if (e.startsWith('INFORMATION REQUESTED')) return 'INFORMATION REQUESTED'
  if (['SELF', 'SELF EMPLOYED', 'SELFEMPLOYED', 'SELF-EMPLOYED'].includes(e)) return 'SELF-EMPLOYED'
  return e
}

export function employerKeySql(col: string): string {
  const e = `trim(regexp_replace(regexp_replace(upper(strip_accents(coalesce(${col}, ''))), '[.,]', '', 'g'), '\\s+', ' ', 'g'))`
  return `(case
    when ${e} in ('N/A', 'NA', 'NULL') then ''
    when starts_with(${e}, 'INFORMATION REQUESTED') then 'INFORMATION REQUESTED'
    when ${e} in ('SELF', 'SELF EMPLOYED', 'SELFEMPLOYED', 'SELF-EMPLOYED') then 'SELF-EMPLOYED'
    else ${e} end)`
}

/** "SMITH, JANE A" -> "JANE A SMITH", for slugs. Names without a comma are kept as filed. */
export function firstLast(name: string): string {
  const i = name.indexOf(',')
  if (i < 0) return name.trim()
  return `${name.slice(i + 1).trim()} ${name.slice(0, i).trim()}`.trim()
}
