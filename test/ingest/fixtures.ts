// Small samples in the shape of the real sources.

/** A 200 response whose connection closes partway through the body, as fetch reports it. */
export const cutOffResponse = () => new Response(new ReadableStream({
  start(controller) {
    controller.enqueue(new TextEncoder().encode('{"results": ['))
    controller.error(new TypeError('terminated'))
  }
}))

export const LEGISLATORS_CURRENT = `
- id: { bioguide: C000127, govtrack: 300018, lis: S275, fec: [S8WA00194, H2WA01054], wikidata: Q22250 }
  name: { first: Maria, last: Cantwell, official_full: Maria Cantwell }
  terms:
  - { type: rep, start: '1993-01-05', end: '1995-01-03', state: WA, district: 1, party: Democrat }
  - { type: sen, start: '2019-01-03', end: '2025-01-03', state: WA, party: Democrat }
  - { type: sen, start: '2025-01-03', end: '2031-01-03', state: WA, party: Democrat, url: 'https://www.cantwell.senate.gov' }
- id: { bioguide: S000001, fec: [H6AZ07001] }
  name: { first: John, last: Smith, official_full: John Smith }
  terms:
  - { type: rep, start: '2025-01-03', end: '2027-01-03', state: AZ, district: 7, party: Republican }
- id: { bioguide: S000002 }
  name: { first: Jonathan, nickname: John, last: Smith }
  terms:
  - { type: rep, start: '2025-01-03', end: '2027-01-03', state: AK, district: 0, party: Independent, caucus: Democrat }
`

export const LEGISLATORS_HISTORICAL = `
- id: { bioguide: O000001 }
  name: { first: Old, last: Member }
  terms:
  - { type: rep, start: '1991-01-03', end: '1993-01-03', state: OH, district: 3, party: Whig }
- id: { bioguide: R000001, fec: [H2NY01001] }
  name: { first: Recent, middle: Q, last: Former, suffix: Jr. }
  terms:
  - { type: rep, start: '2021-01-03', end: '2023-01-03', state: NY, district: 1, party: Democrat }
`

export const CM = [
  'C00000059|HALLMARK CARDS, INC. PAC (HALLPAC)|KLEIN, CASSIE MS.|2501 MCGEE, MD853||KANSAS CITY|MO|64108|B|Q|UNK|M|C|HALLMARK CARDS, INC.|',
  'C00000060|HALLMARK CARDS, INC. PAC (HALLPAC)|DOE|1 MAIN||KANSAS CITY|MO|64108|U|N|UN|Q|||',
  'C00100001|CANTWELL FOR SENATE|TREASURER|1 ST||SEATTLE|WA|98101|P|S|DEM|Q||  |S8WA00194',
  'C00100002|SMITH FOR CONGRESS|TREASURER|1 ST||PHOENIX|AZ|85001|P|H|REP|Q|||H6AZ07001',
  'BADROW|NO ID'
].join('\n')

export const CCL = [
  'S8WA00194|2030|2026|C00100001|S|P|1',
  'H6AZ07001|2026|2026|C00100002|H|P|2',
  'H6AZ07001|2026|2026|C00100002|H|P|3',
  'H9XX99999|2026|2026|C00100002|H|P|4',
  'H6AZ07001|2026|2026|C00100002|H||5'
].join('\n')
