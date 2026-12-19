import { describe, expect, it } from 'vitest'
import {
  azCycles, classify, collectCycle, collectRows, computeCycle, emptyCollected, fetchCommittee, filingFor, isoDate,
  orgKey, parseAzName, partyCode, toFilings, TxnIds, type ApiTransaction, type CommitteeInfo
} from '../../ingest/jobs/az-contributions.ts'
import {
  BREWER, BREWER_MASTER, FONTES, fixtureApi, HIDDEN, OFFICEHOLDER, Q1, Q2, Q3, Q4_2024, REPORTS, SMITH, TRANSACTIONS_2026
} from './az-contributions.fixtures'

async function computed() {
  const { get } = fixtureApi()
  const collected = await collectCycle(get, 2026, 2, 4)
  const infos = new Map<number, CommitteeInfo>()
  for (const id of new Set(collected.receipts.map(r => r.committeeId))) infos.set(id, await fetchCommittee(get, id))
  return { collected, data: computeCycle(collected.receipts, infos, collected.committeeNames) }
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

describe('transaction types', () => {
  it('classifies by type name', () => {
    expect(classify('Contribution from Individuals', 2)).toEqual({ kind: 'individual', refund: false })
    expect(classify('Refund Contribution from Individual', 43)).toEqual({ kind: 'individual', refund: true })
    expect(classify('Contributions from PACs', 115)).toEqual({ kind: 'pac', refund: false })
    expect(classify('PAC In-Kind Contribution', 185)).toEqual({ kind: 'pac', refund: false })
    expect(classify('Contributions from Parties', 116)).toEqual({ kind: 'party', refund: false })
    expect(classify('Refund Contribution from PAC')).toEqual({ kind: 'pac', refund: true })
    expect(classify('In-State Contributions $100 or Less', 5)).toEqual({ kind: 'unitemized' })
  })

  it('skips placeholders and keeps every other type out', () => {
    expect(classify(null, -1)).toBeNull()
    expect(classify('', 2)).toBeNull()
    expect(classify('Contribution from Individuals', -2)).toBeNull()
    for (const type of ['Contribution from Candidate', 'Loans Received', 'Loan from Individual', 'Interest Income',
      'Transfer from Exploratory Committee', 'Contributions to Candidates', 'Operating Expense',
      'Contributions from Business', 'Earmarked Contribution from Individual']) {
      expect(classify(type, 99), type).toEqual({ kind: 'other' })
    }
  })
})

describe('small values', () => {
  it('maps party names to codes', () => {
    expect(partyCode('Democratic')).toBe('DEM')
    expect(partyCode('Republican')).toBe('REP')
    expect(partyCode('Libertarian')).toBe('LIB')
    expect(partyCode('Green')).toBe('GRE')
    expect(partyCode('N/A')).toBe('UNK')
    expect(partyCode(null)).toBe('UNK')
    expect(partyCode('NonPartisian')).toBe('NNE')
    expect(partyCode('No Labels')).toBe('OTH')
    expect(partyCode('Americans Elect')).toBe('OTH')
  })

  it('parses candidate names, keeping the filer\'s capitals', () => {
    expect(parseAzName('Hobbs, Katie')).toMatchObject({ fullName: 'Katie Hobbs', firstName: 'Katie', lastName: 'Hobbs', suffix: null })
    expect(parseAzName('DeGrazia, Mark').fullName).toBe('Mark DeGrazia')
    expect(parseAzName('MAYES, KRIS').fullName).toBe('Kris Mayes')
    expect(parseAzName('Smith Jr., John Q.')).toMatchObject({ fullName: 'John Q. Smith, Jr.', middleName: 'Q.', suffix: 'Jr.' })
    expect(parseAzName('Gonzales II, Raquel')).toMatchObject({ fullName: 'Raquel Gonzales, II', suffix: 'II' })
    expect(parseAzName('Hernandez, Consuelo "Connie"')).toMatchObject({ fullName: 'Consuelo Hernandez', nickname: 'Connie' })
    expect(parseAzName('de la Cruz, María').fullName).toBe('María de la Cruz')
    expect(parseAzName('O\'Halleran, Tom').fullName).toBe('Tom O\'Halleran')
    expect(parseAzName('Katie Hobbs').fullName).toBe('Katie Hobbs')
  })

  it('reads dates and keys', () => {
    expect(isoDate('10/15/2026')).toBe('2026-10-15')
    expect(isoDate('4/5/2026')).toBe('2026-04-05')
    expect(isoDate('2026-09-30T00:00:00')).toBe('2026-09-30')
    expect(isoDate('soon')).toBeNull()
    expect(orgKey('Republican Legislative District 4')).toBe('REPUBLICAN LEGISLATIVE DISTRICT 4')
    expect(orgKey('Arizona Realtors® PAC, Inc.')).toBe('ARIZONA REALTORS PAC INC')
    expect(orgKey('Smith & Jones PAC')).toBe('SMITH AND JONES PAC')
  })

  it('reads the cycles to load', () => {
    expect(azCycles(undefined)).toEqual([2024, 2026])
    expect(azCycles('2026')).toEqual([2026])
    expect(azCycles('2026,2022')).toEqual([2026])
  })
})

describe('transaction IDs', () => {
  const row: ApiTransaction = TRANSACTIONS_2026.find(t => t.transactionLastName === 'Kucharo')!

  it('are stable across runs and distinct for identical rows', () => {
    const a = new TxnIds(2026)
    const b = new TxnIds(2026)
    const first = [a.next(row), a.next({ ...row }), a.next({ ...row, amount: 11 })]
    expect([b.next(row), b.next(row), b.next({ ...row, amount: 11 })]).toEqual(first)
    expect(first[0]).toMatch(/^az:2026:100622:[0-9a-f]{12}:1$/)
    expect(first[1]).toBe(first[0]!.replace(/:1$/, ':2'))
    expect(first[2]!.endsWith(':1')).toBe(true)
    expect(new Set(first).size).toBe(3)
  })

  it('differ by cycle and committee', () => {
    expect(new TxnIds(2024).next(row)).not.toBe(new TxnIds(2026).next(row))
    expect(new TxnIds(2026).next({ ...row, committeeId: BREWER })).toContain(`:${BREWER}:`)
  })
})

describe('filings', () => {
  const filings = toFilings(FONTES, REPORTS[FONTES]!)

  it('keeps public reports with a PDF, by period end', () => {
    expect(filings.map(f => f.filingId)).toEqual([`az:${Q4_2024}`, `az:${Q1}`, `az:${Q2}`, `az:${Q3}`])
    expect(filings.some(f => f.filingId.includes(HIDDEN))).toBe(false)
    expect(filings[1]).toEqual({
      filingId: `az:${Q1}`, committeeId: FONTES, name: '2026 - Quarter 1', periodEnd: '2026-04-15', filedOn: '2026-04-15',
      url: `https://seethemoney.az.gov/PublicReports/2026/${Q1}.pdf`
    })
  })

  it('credits a transaction to the first report ending on or after its date', () => {
    expect(filingFor(filings, FONTES, '2024-10-01')).toBe(`az:${Q4_2024}`)
    expect(filingFor(filings, FONTES, '2026-04-15')).toBe(`az:${Q1}`)
    expect(filingFor(filings, FONTES, '2026-04-16')).toBe(`az:${Q2}`)
    expect(filingFor(filings, FONTES, '2026-11-01')).toBe(`az:${Q3}`)
    expect(filingFor(filings, FONTES, null)).toBe(`az:${Q3}`)
    expect(filingFor([], BREWER, '2026-01-01')).toBe(`az:committee:${BREWER}`)
  })
})

describe('collecting', () => {
  it('pages through every row, skipping placeholders, lump sums and other types', async () => {
    const { get, requests } = fixtureApi()
    const c = await collectCycle(get, 2026, 2, 4)
    expect(requests.filter(r => r.startsWith('/api/transactions'))).toHaveLength(Math.ceil(TRANSACTIONS_2026.length / 4))
    expect(requests[0]).toBe('/api/transactions/search?filerTypeId=1&cycleId=44&page=1&pageSize=4')
    expect(c.rowsRead).toBe(TRANSACTIONS_2026.length)
    expect(c.totalCount).toBe(TRANSACTIONS_2026.length)
    expect(c.placeholders).toBe(2)
    expect(c.unitemized).toEqual({ count: 1, cents: 11924696 })
    expect([...c.skipped]).toEqual([
      ['Contribution from Candidate', { count: 1, cents: 500000 }],
      ['Loans Received', { count: 1, cents: 250000 }]
    ])
    expect(c.receipts.some(r => r.name === 'Multiple Contributors')).toBe(false)
    expect(new Set(c.receipts.map(r => r.txnId)).size).toBe(c.receipts.length)
  })

  it('stores refunds as negative amounts whatever their sign', () => {
    const c = emptyCollected()
    const refund: ApiTransaction = { ...TRANSACTIONS_2026.find(t => t.transactionTypeId === 43)!, amount: 75 }
    collectRows(c, [refund, { ...refund, amount: -75 }], new TxnIds(2026))
    expect(c.receipts.map(r => [r.kind, r.refund, r.cents])).toEqual([['individual', true, -7500], ['individual', true, -7500]])
  })

  it('keys individuals like FEC donors and PACs by name', async () => {
    const { collected } = await computed()
    const jane = collected.receipts.filter(r => r.name === 'Doe, Jane')
    expect(new Set(jane.map(r => r.key))).toEqual(new Set(['DOE, JANE|85001']))
    const nfib = collected.receipts.filter(r => r.kind === 'pac')
    expect(new Set(nfib.map(r => r.key)).size).toBe(1)
  })

  it('rejects a cycle it has no ID for', async () => {
    await expect(collectCycle(fixtureApi().get, 2022)).rejects.toThrow(/No See The Money cycle ID/)
  })
})

describe('computing a cycle', () => {
  it('makes candidate committees recipients and skips other filer types', async () => {
    const { data } = await computed()
    expect(data.committees.map(c => [c.committeeId, c.personKey, c.party])).toEqual([
      [FONTES, String(FONTES), 'DEM'], [BREWER, String(BREWER_MASTER), 'REP'], [SMITH, String(SMITH), 'UNK']
    ])
    expect([...data.skippedCommittees]).toEqual([['Officeholder Expenses', 1]])
    expect(data.contributions.some(c => c.committeeId === OFFICEHOLDER)).toBe(false)
    expect(data.people.map(p => [p.personKey, p.name.fullName, p.slugCandidates])).toEqual([
      [String(FONTES), 'Adrian Fontes', ['Adrian Fontes', 'Adrian Fontes az', 'Adrian Fontes Secretary of State']],
      [String(SMITH), 'John Smith', ['John Smith', 'John Smith az', 'John Smith State Senator - District No. 7']],
      [String(BREWER_MASTER), 'River Brewer', ['River Brewer', 'River Brewer az', 'River Brewer State Representative - District 1']]
    ])
  })

  it('keeps individual, PAC and party money apart, with refunds and without lump sums', async () => {
    const { data } = await computed()
    expect(data.cycleTotals.map(t => ({
      person: t.personKey, individual: dollars(t.individual), individualCount: t.individualCount,
      pac: dollars(t.pac), pacCount: t.pacCount, party: dollars(t.party), partyCount: t.partyCount, filing: t.filingId
    }))).toEqual([
      { person: String(FONTES), individual: '3370.00', individualCount: 7, pac: '2300.00', pacCount: 2, party: '0.00', partyCount: 0, filing: `az:${Q3}` },
      { person: String(SMITH), individual: '100.00', individualCount: 1, pac: '0.00', pacCount: 0, party: '0.00', partyCount: 0, filing: `az:committee:${SMITH}` },
      { person: String(BREWER_MASTER), individual: '1250.00', individualCount: 2, pac: '0.00', pacCount: 0, party: '7500.00', partyCount: 1, filing: `az:committee:${BREWER}` }
    ])
    expect(data.unmatchedRefunds).toEqual({ count: 1, cents: -50000 })
  })

  it('names individuals at $1,000 or more net of refunds, per recipient', async () => {
    const { data } = await computed()
    expect(data.namedDonors.map(d => [d.name, d.employer, d.state, d.aliases.length])).toEqual([
      ['Doe, Jane', 'Acme Corp', 'az', 2],
      ['Kim, Yu', 'City of Tempe', 'az', 1]
    ])
    const individual = data.donorTotals.filter(t => t.sourceKey.startsWith('az-indiv:'))
    expect(individual.map(t => [t.personKey, dollars(t.cents), t.count, t.firstOn, t.lastOn, t.filingId])).toEqual([
      [String(FONTES), '1000.00', 2, '2026-01-15', '2026-05-01', `az:${Q2}`],
      [String(FONTES), '1500.00', 1, '2026-11-01', '2026-11-01', `az:${Q3}`],
      [String(BREWER_MASTER), '1200.00', 1, '2026-08-01', '2026-08-01', `az:committee:${BREWER}`]
    ])
    // Named donors' rows, refund included; no rows for anyone below the threshold.
    const rows = data.contributions.filter(c => c.sourceKey.startsWith('az-indiv:'))
    expect(rows.map(c => dollars(c.cents))).toEqual(['600.00', '500.00', '-100.00', '1500.00', '1200.00'])
    expect(rows.map(c => c.filingId)).toEqual([`az:${Q1}`, `az:${Q2}`, `az:${Q2}`, `az:${Q3}`, `az:committee:${BREWER}`])
  })

  it('sums everyone else by employer and all itemized individual money by state', async () => {
    const { data } = await computed()
    expect(data.employerTotals.map(g => [g.personKey, g.group, dollars(g.cents), g.count])).toEqual([
      [String(FONTES), 'NOT EMPLOYED', '270.00', 3],
      [String(FONTES), 'SELF-EMPLOYED', '600.00', 1],
      [String(SMITH), '', '100.00', 1],
      [String(BREWER_MASTER), '', '50.00', 1]
    ])
    expect(data.stateTotals.map(g => [g.personKey, g.group, dollars(g.cents), g.count])).toEqual([
      [String(FONTES), 'az', '2770.00', 6],
      [String(FONTES), 'ca', '600.00', 1],
      [String(SMITH), 'az', '100.00', 1],
      [String(BREWER_MASTER), 'az', '1200.00', 1],
      [String(BREWER_MASTER), '', '50.00', 1]
    ])
    for (const t of data.cycleTotals) {
      const states = data.stateTotals.filter(g => g.personKey === t.personKey).reduce((s, g) => s + g.cents, 0)
      expect(states).toBe(t.individual)
    }
  })

  it('names every PAC and party, whatever the amount', async () => {
    const { data } = await computed()
    expect(data.orgDonors).toEqual([
      {
        sourceKey: 'az-name:NATIONAL FEDERATION OF INDEPENDENT BUSINESS ARIZONA POLITICAL ACTION COMMITTEE',
        name: 'National Federation of Independent Business Arizona Political Action Committee', filerType: 'pac'
      },
      { sourceKey: 'az-name:REPUBLICAN LEGISLATIVE DISTRICT 4', name: 'Republican Legislative District 4', filerType: 'party' }
    ])
    const orgTotals = data.donorTotals.filter(t => t.sourceKey.startsWith('az-name:'))
    expect(orgTotals.map(t => [dollars(t.cents), t.count, t.filingId])).toEqual([
      ['2300.00', 2, `az:${Q3}`],
      ['7500.00', 1, `az:committee:${BREWER}`]
    ])
  })

  it('lists only the reports its rows are credited to', async () => {
    const { data } = await computed()
    expect(data.filings.map(f => f.filingId)).toEqual([`az:${Q1}`, `az:${Q2}`, `az:${Q3}`])
  })
})
