import { describe, expect, it } from 'vitest'
import { candidateName, committeeName, directBySide, issueCounts, issuePage, membersFor, raceOf, sideOf, tagsFor } from '../app/utils/issue'
import { ALL_ISSUES, answeredRecord, emptyIssueNames, issueRank, MAX_ISSUE_NAME, MORE_ISSUES, officialName, parseIssueNames, renamedRecord, shouldAskAboutName } from '../app/utils/issues'

const page = issuePage('gun-policy')!

describe('issue helpers', () => {
  it('turns FEC names into display names', () => {
    expect(candidateName('TALARICO, JAMES')).toBe('James Talarico')
    expect(candidateName('HUDSON, RICHARD L. JR.')).toBe('Richard L. Hudson Jr.')
    expect(candidateName('PELOSI')).toBe('Pelosi')
  })

  it('labels races by the office the candidate ID is filed for', () => {
    expect(raceOf({ office: 'senate', state: 'TX', district: '00' })).toBe('U.S. Senate, TX')
    expect(raceOf({ office: 'house', state: 'NY', district: '08' })).toBe('U.S. House, NY-08')
  })

  it('ranks only the v1 lenses', () => {
    expect(issueRank('money-in-politics')).toBe(1)
    expect(issueRank('gun-policy')).toBe(9)
    expect(issueRank(MORE_ISSUES[0]!.slug)).toBeNull()
    expect(new Set(ALL_ISSUES.map(i => i.slug)).size).toBe(ALL_ISSUES.length)
  })

  it('goes by the official CRS name when there is one', () => {
    const gun = ALL_ISSUES.find(i => i.slug === 'gun-policy')!
    expect(officialName(gun)).toBe('Firearms and explosives')
    expect(officialName({ slug: 'x', name: 'Working name' })).toBe('Working name')
  })

  it('reads saved names as a versioned record, keeping known issues only', () => {
    const at = '2026-12-22T17:00:00.000Z'
    expect(parseIssueNames(null)).toEqual(emptyIssueNames())
    expect(parseIssueNames('not json')).toEqual(emptyIssueNames())
    expect(parseIssueNames(JSON.stringify({ version: 2, names: { 'gun-policy': { name: 'x', updatedAt: at } } }))).toEqual(emptyIssueNames())
    expect(parseIssueNames(JSON.stringify({
      version: 1,
      names: {
        'gun-policy': { name: '  Gun   policy ', updatedAt: at },
        'nope': { name: 'x', updatedAt: at },
        'housing': { name: '   ', updatedAt: at },
        'education': { name: 'Schools', updatedAt: 'yesterday' }
      }
    }))).toEqual({ version: 1, names: { 'gun-policy': { name: 'Gun policy', updatedAt: at } }, choices: {} })
    expect(parseIssueNames(JSON.stringify({ version: 1, names: { abortion: { name: 'a'.repeat(100), updatedAt: at } } })).names.abortion?.name).toHaveLength(MAX_ISSUE_NAME)
  })

  it('asks a reader about a recommended name once, and only for a topic they named', () => {
    const at = '2026-12-22T17:00:00.000Z'
    const topic = { slug: 'abortion', name: 'Abortion', recommended: 'Reproductive health' }
    const named = { ...emptyIssueNames(), names: { abortion: { name: 'Abortion access', updatedAt: at } } }
    expect(shouldAskAboutName(emptyIssueNames(), topic)).toBe(false)
    expect(shouldAskAboutName(named, topic)).toBe(true)
    expect(shouldAskAboutName({ ...named, choices: { abortion: { recommended: 'Reproductive health', answer: 'kept', decidedAt: at } } }, topic)).toBe(false)
    expect(shouldAskAboutName({ ...named, choices: { abortion: { recommended: 'Older name', answer: 'kept', decidedAt: at } } }, topic)).toBe(true)
    expect(shouldAskAboutName(named, { ...topic, recommended: 'Abortion access' })).toBe(false)
  })

  it('has no page for issues without positions on file', () => {
    expect(issuePage('housing')).toBeNull()
    expect(issueCounts('housing')).toBeNull()
  })
})

describe('gun policy fixture', () => {
  it('sides groups by their stance on the anchor bill', () => {
    expect(sideOf(page, 'nra')).toBe('opposed')
    expect(sideOf(page, 'everytown')).toBe('favor')
    expect(tagsFor(page, 'hr38-119', 'supports').map(t => t.group)).toEqual(['nra'])
  })

  it('gives every tag a source, a check date and a known group and bill', () => {
    for (const t of page.tags) {
      expect(t.source.url).toMatch(/^https:\/\//)
      expect(t.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(page.groups.some(g => g.key === t.group)).toBe(true)
      expect(page.bills.some(b => b.key === t.bill)).toBe(true)
    }
  })

  it('ties every committee with money to a group with a position', () => {
    for (const c of page.data.committees) {
      expect(committeeName(page, c.committeeId)).not.toBe(c.committeeId)
    }
  })

  it('keeps each side\'s recipients in that side\'s PAC total, and direct money apart from outside spending', () => {
    const sideTotal = (side: 'favor' | 'opposed') => page.data.committees
      .filter(c => page.groups.some(g => g.committees.some(x => x.committeeId === c.committeeId) && sideOf(page, g.key) === side))
      .reduce((s, c) => s + c.direct, 0)
    for (const side of ['favor', 'opposed'] as const) {
      const listed = page.data.recipients[side].reduce((s, r) => s + r.amount, 0)
      expect(listed).toBeLessThanOrEqual(sideTotal(side))
      const byState = page.data.byState.filter(r => r.side === side).reduce((s, r) => s + r.amount, 0)
      expect(Math.round(byState)).toBeLessThanOrEqual(Math.round(sideTotal(side)))
    }
    // Outside spending rows are their own kind; none is counted in the direct totals.
    expect(page.data.outside.every(r => r.kind === 'supporting' || r.kind === 'opposing')).toBe(true)
  })

  it('matches the Senate tally for members serving now', () => {
    const s = page.data.senators
    const yea = s.filter(m => m.vote === 'yea').length
    const nay = s.filter(m => m.vote === 'nay').length
    const vote = page.bills[0]!.votes.find(v => v.chamber === 'senate')!
    expect(yea).toBeLessThanOrEqual(vote.yea)
    expect(nay).toBeLessThanOrEqual(vote.nay)
  })
})

describe('issue names: rename, revert and answer', () => {
  const NOW = '2026-12-31T00:00:00.000Z'
  const gun = ALL_ISSUES.find(i => i.slug === 'gun-policy')!
  const topic = { slug: 'gun-policy', name: 'Gun policy', recommended: 'Firearms' }

  it('saves a trimmed name and keeps other issues', () => {
    const start = renamedRecord(emptyIssueNames(), ALL_ISSUES.find(i => i.slug === 'housing')!, 'Rent', NOW)
    const next = renamedRecord(start, gun, '  Guns  ', NOW)
    expect(next.names['gun-policy']).toEqual({ name: 'Guns', updatedAt: NOW })
    expect(next.names.housing?.name).toBe('Rent')
  })

  it('reverts on a blank name or the official name', () => {
    const named = renamedRecord(emptyIssueNames(), gun, 'Guns', NOW)
    expect(renamedRecord(named, gun, '   ', NOW).names['gun-policy']).toBeUndefined()
    expect(renamedRecord(named, gun, officialName(gun), NOW).names['gun-policy']).toBeUndefined()
  })

  it('records "used" and switches to the recommended name', () => {
    const own = renamedRecord(emptyIssueNames(), topic, 'My guns topic', NOW)
    const next = answeredRecord(own, topic, 'used', NOW)
    expect(next.names['gun-policy']?.name).toBe('Firearms')
    expect(next.choices['gun-policy']).toEqual({ recommended: 'Firearms', answer: 'used', decidedAt: NOW })
    expect(shouldAskAboutName(next, topic)).toBe(false)
  })

  it('records "kept" and leaves the reader\'s name', () => {
    const own = renamedRecord(emptyIssueNames(), topic, 'My guns topic', NOW)
    const next = answeredRecord(own, topic, 'kept', NOW)
    expect(next.names['gun-policy']?.name).toBe('My guns topic')
    expect(next.choices['gun-policy']?.answer).toBe('kept')
    expect(shouldAskAboutName(next, topic)).toBe(false)
  })

  it('changes nothing when there is no recommendation', () => {
    const own = renamedRecord(emptyIssueNames(), gun, 'Guns', NOW)
    expect(answeredRecord(own, gun, 'used', NOW)).toBe(own)
  })
})

describe('issue money and chambers', () => {
  const page = issuePage('gun-policy')!
  it('sums direct money per side of the anchor bill only', () => {
    const favor = directBySide(page, 'favor')
    const opposed = directBySide(page, 'opposed')
    expect(favor).toBeGreaterThan(0)
    expect(opposed).toBeGreaterThan(0)
    const nra = page.data.committees.find(c => c.committeeId === 'C00053553')!
    expect(opposed).toBeGreaterThanOrEqual(nra.direct)
  })
  it('has senators on file and no House members yet', () => {
    expect(membersFor(page, 'senate').length).toBeGreaterThan(0)
    expect(membersFor(page, 'house')).toEqual([])
  })
})
