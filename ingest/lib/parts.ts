// The ingest's jobs in parts, for .github/workflows/ingest.yml: each part runs
// on a runner of its own with its own time limit, so a slow or failed part does
// not stop another, and one part can be run again by itself.
//
// `people` runs first, since the rest look up the people, races and committees
// it loads. The others run at the same time, so jobs belong in the same part when
// one reads what the other writes, or when both write the same tables:
//   money     donors and contributions, then who funds each committee (from the same
//             files, already on disk) and the matching of donor records
//   congress  bills, then the votes on them
//   lobbying  its own tables only
// OpenFEC (money) and Congress.gov (congress) take the same api.data.gov key, but
// each states a limit of its own for it (60 requests a minute; 5,000 an hour).

export const PARTS = {
  people: ['census-zcta-districts', 'legislators', 'fec-candidates', 'election-results', 'fec-committees', 'fec-summaries'],
  money: ['fec-contributions', 'fec-outside-spending', 'fec-committee-funding', 'az-contributions', 'donor-resolution'],
  congress: ['congress-bills', 'congress-votes'],
  lobbying: ['lda']
} as const satisfies Record<string, readonly string[]>

export type Part = keyof typeof PARTS

export const isPart = (name: string): name is Part => Object.hasOwn(PARTS, name)

/** The jobs of `part`, or those of them in `names` when it is not empty. */
export function jobsInPart(part: Part, names: string[] = []): string[] {
  return PARTS[part].filter(job => !names.length || names.includes(job))
}
