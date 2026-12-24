import type { DonorHit, PlaceResult, SearchGroups } from '#shared/types/search'
import {
  billCode, billHref, billSession, committeeKind, donorHref, partyChip, personHref, personMeta,
  STATE_NAMES
} from '#shared/utils/search'

export type SearchGroupName = 'Zip code' | 'Address' | 'People' | 'Donors' | 'Committees' | 'Bills'

/** One row in the search dropdown or on the home page. */
export interface SearchItem {
  key: string
  group: SearchGroupName
  href: string
  title: string
  meta: string
  /** 'party': a party-colored initial; the others are icons. */
  icon: 'party' | 'place' | 'donor' | 'committee' | 'bill'
  /** Party class (p-dem, p-rep, p-oth) and letter, for people. */
  partyClass?: string
  initial?: string
}

/** Home page address for a place: the lookup lives in the URL. */
export const placeHref = (q: string) => `/?q=${encodeURIComponent(q)}`

/** "1 race", "3 races". */
export const countLabel = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The place row's meta line: the number of races, or why there are none. */
export function placeMeta(place: PlaceResult): string {
  if (!place.found) return place.kind === 'zip' ? 'No districts on file for this ZIP code' : 'No districts found for this address'
  if (place.races.length) return countLabel(place.races.length, 'race')
  return countLabel(place.officials.length, 'official')
}

/** "Organization · Virginia". */
export const donorMeta = (d: DonorHit) =>
  ['Organization', d.state ? STATE_NAMES[d.state] ?? d.state.toUpperCase() : null].filter(Boolean).join(' · ')

/** Rows in display order: the place first, then People, Donors, Committees and Bills. */
export function searchItems(groups: SearchGroups, place: PlaceResult | null, query: string): SearchItem[] {
  const items: SearchItem[] = []
  if (place) {
    items.push({
      key: `place-${place.label}`,
      group: place.kind === 'zip' ? 'Zip code' : 'Address',
      href: placeHref(query),
      title: `Races for ${place.label}`,
      meta: placeMeta(place),
      icon: 'place'
    })
  }
  for (const p of groups.people) {
    const chip = partyChip(p.party)
    items.push({
      key: `person-${p.slug}`,
      group: 'People',
      href: personHref(p.slug),
      title: p.name,
      meta: personMeta(p),
      icon: 'party',
      partyClass: chip.cls,
      initial: chip.letter
    })
  }
  for (const d of groups.donors) {
    items.push({
      key: `donor-${d.slug}`,
      group: 'Donors',
      href: donorHref(d.slug),
      title: d.name,
      meta: donorMeta(d),
      icon: 'donor'
    })
  }
  for (const c of groups.committees) {
    items.push({
      key: `committee-${c.slug}`,
      group: 'Committees',
      href: donorHref(c.slug),
      title: c.name,
      meta: committeeKind(c),
      icon: 'committee'
    })
  }
  for (const b of groups.bills) {
    items.push({
      key: `bill-${b.jurisdiction}-${b.session}-${b.slug}`,
      group: 'Bills',
      href: billHref(b),
      title: `${billCode(b)} · ${b.title}`,
      meta: billSession(b),
      icon: 'bill'
    })
  }
  return items
}

/** Items split into their groups, keeping each item's place in the full list (for keyboard focus). */
export function groupItems(items: SearchItem[]): { group: SearchGroupName, items: (SearchItem & { index: number })[] }[] {
  const out: { group: SearchGroupName, items: (SearchItem & { index: number })[] }[] = []
  items.forEach((item, index) => {
    const last = out.at(-1)
    if (last && last.group === item.group) last.items.push({ ...item, index })
    else out.push({ group: item.group, items: [{ ...item, index }] })
  })
  return out
}
