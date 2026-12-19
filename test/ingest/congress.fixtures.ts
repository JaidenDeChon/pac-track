// Samples in the shape of api.congress.gov v3 responses (checked against live
// responses, December 2026) and www.senate.gov roll-call XML.
// People: the legislators fixtures (S000001, S000002, R000001, C000127 / LIS S275)
// plus the extra members in EXTRA_MEMBERS.

export const EXTRA_MEMBERS = [
  { bioguide: 'H000001', lis: null, name: 'House Rep One' },
  { bioguide: 'H000002', lis: null, name: 'House Dem Two' },
  { bioguide: 'H000003', lis: null, name: 'House Dem Three' },
  { bioguide: 'S000010', lis: 'S900', name: 'Senate Rep One' },
  { bioguide: 'S000011', lis: 'S901', name: 'Senate Rep Two' },
  { bioguide: 'S000012', lis: 'S902', name: 'Senate Dem Three' }
]

const api = (path: string) => `https://api.congress.gov/v3/${path}?format=json`

export const BILL_LIST = [
  {
    congress: 119,
    introducedDate: '2025-01-03',
    latestAction: { actionDate: '2025-03-01', text: 'Passed/agreed to in House: On passage Passed by the Yeas and Nays: 215 - 210.' },
    number: '2',
    originChamber: 'House',
    originChamberCode: 'H',
    title: 'Example Act',
    type: 'HR',
    updateDate: '2025-03-02',
    updateDateIncludingText: '2025-03-02',
    url: api('bill/119/hr/2')
  },
  {
    congress: 119,
    introducedDate: '2025-01-06',
    latestAction: { actionDate: '2025-02-10', text: 'Passed Senate without amendment by Yea-Nay Vote. 52 - 46. Record Vote Number: 1.' },
    number: '5',
    originChamber: 'Senate',
    originChamberCode: 'S',
    title: 'Senate Example Act',
    type: 'S',
    updateDate: '2025-02-11',
    updateDateIncludingText: '2025-02-11',
    url: api('bill/119/s/5')
  },
  {
    congress: 119,
    introducedDate: '2025-01-09',
    latestAction: { actionDate: '2025-01-09', text: 'Referred to the House Committee on Rules.' },
    number: '10',
    originChamber: 'House',
    originChamberCode: 'H',
    title: 'Providing for consideration of the bill (H.R. 2) to require examples.',
    type: 'HRES',
    updateDate: '2025-01-10',
    updateDateIncludingText: '2025-01-10',
    url: api('bill/119/hres/10')
  }
]

const listItem = (type: string, number: string) => BILL_LIST.find(b => b.type === type && b.number === number)!

export const BILL_ITEMS: Record<string, unknown> = {
  'bill/119/hr/2': {
    bill: {
      ...listItem('HR', '2'),
      updateDate: '2025-03-02T14:05:11Z',
      updateDateIncludingText: '2025-03-02T14:05:11Z',
      legislationUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/2',
      sponsors: [{ bioguideId: 'S000001', fullName: 'Rep. Smith, John [R-AZ-7]', party: 'R', state: 'AZ', district: 7, isByRequest: 'N' }],
      textVersions: { count: 2, url: api('bill/119/hr/2/text') },
      titles: { count: 5, url: api('bill/119/hr/2/titles') },
      summaries: { count: 2, url: api('bill/119/hr/2/summaries') },
      cboCostEstimates: [
        {
          description: 'As ordered reported by the House Committee on Ways and Means on February 12, 2025',
          pubDate: '2025-02-20T15:00:00Z',
          title: 'H.R. 2, Example Act',
          url: 'https://www.cbo.gov/publication/60001'
        },
        {
          description: 'Duplicate listing',
          pubDate: '2025-02-20T15:00:00Z',
          title: 'H.R. 2, Example Act',
          url: 'https://www.cbo.gov/publication/60001'
        }
      ]
    },
    request: { billNumber: '2', billType: 'hr', congress: '119', contentType: 'application/json', format: 'json' }
  },
  'bill/119/hr/2/titles': {
    pagination: { count: 5 },
    titles: [
      { title: 'Example Act', titleType: 'Display Title', titleTypeCode: 45, updateDate: '2025-03-02T14:00:00Z' },
      { title: 'To require examples, and for other purposes.', titleType: 'Official Title as Introduced', titleTypeCode: 6, updateDate: '2025-01-04T08:00:00Z' },
      { title: 'Example Act of 2025', titleType: 'Short Title(s) as Introduced', titleTypeCode: 101, updateDate: '2025-01-04T08:00:00Z' },
      { title: 'Example Act', titleType: 'Short Title(s) as Passed House', titleTypeCode: 104, updateDate: '2025-03-02T10:00:00Z' },
      { title: 'Portion Act', titleType: 'Short Titles as Passed House for portions of this bill', titleTypeCode: 105, updateDate: '2025-03-02T11:00:00Z' }
    ]
  },
  'bill/119/s/5': {
    bill: {
      ...listItem('S', '5'),
      updateDate: '2025-02-11T09:00:00Z',
      updateDateIncludingText: '2025-02-11T09:00:00Z',
      legislationUrl: 'https://www.congress.gov/bill/119th-congress/senate-bill/5',
      sponsors: [{ bioguideId: 'C000127', fullName: 'Sen. Cantwell, Maria [D-WA]', party: 'D', state: 'WA', isByRequest: 'N' }],
      textVersions: { count: 0, url: api('bill/119/s/5/text') },
      titles: { count: 2, url: api('bill/119/s/5/titles') }
    }
  },
  'bill/119/hres/10': {
    bill: {
      ...listItem('HRES', '10'),
      updateDate: '2025-01-10T12:00:00Z',
      updateDateIncludingText: '2025-01-10T12:00:00Z',
      legislationUrl: 'https://www.congress.gov/bill/119th-congress/house-resolution/10',
      sponsors: [{ bioguideId: 'Z999999', fullName: 'Rep. Unknown [D-ZZ-1]' }],
      textVersions: { count: 1 },
      titles: { count: 2 }
    }
  }
}

export const SUMMARIES = [
  {
    actionDate: '2025-01-03',
    actionDesc: 'Introduced in House',
    bill: { congress: 119, number: '2', originChamber: 'House', originChamberCode: 'H', title: 'Example Act', type: 'HR', updateDateIncludingText: '2025-03-02', url: api('bill/119/hr/2') },
    currentChamber: 'House',
    currentChamberCode: 'H',
    lastSummaryUpdateDate: '2025-01-20T16:00:00Z',
    text: '<p><strong>Example Act</strong></p><p>This bill requires examples.</p>',
    updateDate: '2025-01-20T16:00:05Z',
    versionCode: '00'
  },
  {
    actionDate: '2025-03-01',
    actionDesc: 'Passed House',
    bill: { congress: 119, number: '2', originChamber: 'House', originChamberCode: 'H', title: 'Example Act', type: 'HR', updateDateIncludingText: '2025-03-02', url: api('bill/119/hr/2') },
    currentChamber: 'House',
    currentChamberCode: 'H',
    lastSummaryUpdateDate: '2025-03-05T16:00:00Z',
    text: '<p><strong>Example Act</strong></p><p>This bill requires examples &amp; tests.</p>',
    updateDate: '2025-03-05T16:00:05Z',
    versionCode: '55'
  },
  {
    actionDate: '2025-02-01',
    actionDesc: 'Introduced in House',
    bill: { congress: 119, number: '9999', originChamber: 'House', originChamberCode: 'H', title: 'Not Loaded Act', type: 'HR', url: api('bill/119/hr/9999') },
    lastSummaryUpdateDate: '2025-02-02T16:00:00Z',
    text: '<p>Not loaded.</p>',
    updateDate: '2025-02-02T16:00:05Z',
    versionCode: '00'
  }
]

export const HOUSE_VOTES = [
  {
    congress: 119,
    identifier: 11912025010,
    legislationNumber: '2',
    legislationType: 'HR',
    legislationUrl: 'https://www.congress.gov/bill/119/house-bill/2',
    result: 'Passed',
    rollCallNumber: 10,
    sessionNumber: 1,
    sourceDataURL: 'https://clerk.house.gov/evs/2025/roll010.xml',
    startDate: '2025-03-01T18:56:00-05:00',
    updateDate: '2025-03-02T10:00:00-05:00',
    url: api('house-vote/119/1/10'),
    voteType: 'Yea-And-Nay'
  },
  {
    amendmentAuthor: 'Smith of Arizona Amendment No. 1',
    amendmentNumber: '4',
    amendmentType: 'HAMDT',
    congress: 119,
    identifier: 11912025011,
    result: 'Agreed to',
    rollCallNumber: 11,
    sessionNumber: 1,
    sourceDataURL: 'https://clerk.house.gov/evs/2025/roll011.xml',
    startDate: '2025-03-01T21:10:00-05:00',
    updateDate: '2025-03-02T10:05:00-05:00',
    url: api('house-vote/119/1/11'),
    voteType: 'Recorded Vote'
  }
]

const member = (bioguideID: string, voteCast: string, voteParty: string, voteState = 'AZ') =>
  ({ bioguideID, firstName: 'First', lastName: 'Last', voteCast, voteParty, voteState })

export const HOUSE_MEMBER_VOTES: Record<string, unknown> = {
  'house-vote/119/1/10/members': {
    houseRollCallVoteMemberVotes: {
      ...HOUSE_VOTES[0],
      voteQuestion: 'On Passage',
      results: [
        member('S000001', 'Yea', 'R'),
        member('H000001', 'Yea', 'R'),
        member('H000002', 'Nay', 'D'),
        member('H000003', 'Nay', 'D'),
        member('R000001', 'Yea', 'D', 'NY'),
        member('S000002', 'Nay', 'I', 'AK')
      ]
    },
    request: { congress: '119', contentType: 'application/json', format: 'json', session: '1' }
  },
  'house-vote/119/1/11/members': {
    houseRollCallVoteMemberVotes: {
      ...HOUSE_VOTES[1],
      voteQuestion: 'On Agreeing to the Amendment',
      results: [
        member('S000001', 'No', 'R'),
        member('H000001', 'Aye', 'R'),
        member('H000002', 'Aye', 'D'),
        member('H000003', 'Aye', 'D'),
        member('R000001', 'Present', 'D', 'NY'),
        member('S000002', 'Aye', 'I', 'AK'),
        // Not in the legislators data yet: the vote stays pending until they are.
        member('N000001', 'Not Voting', 'R')
      ]
    }
  }
}

export const SENATE_MENU_119_1 = `<?xml version="1.0" encoding="UTF-8"?>
<vote_summary>
  <congress>119</congress>
  <session>1</session>
  <congress_year>2025</congress_year>
  <votes>
    <vote>
      <vote_number>00002</vote_number>
      <vote_date>11-Feb</vote_date>
      <issue>S.Amdt. 3</issue>
      <question>On the Amendment</question>
      <result>Rejected</result>
      <vote_tally>
        <yeas>1</yeas>
        <nays>3</nays>
      </vote_tally>
      <title>Amendment No. 3 to S. 5</title>
    </vote>
    <vote>
      <vote_number>00001</vote_number>
      <vote_date>10-Feb</vote_date>
      <issue>S. 5</issue>
      <question>On Passage of the Bill</question>
      <result>Passed</result>
      <vote_tally>
        <yeas>3</yeas>
        <nays>1</nays>
      </vote_tally>
      <title>S. 5 as amended; Senate Example Act</title>
    </vote>
  </votes>
</vote_summary>
`

const senateMember = (last: string, first: string, party: string, state: string, cast: string, lis: string) => `
    <member>
      <member_full>${last} (${party}-${state})</member_full>
      <last_name>${last}</last_name>
      <first_name>${first}</first_name>
      <party>${party}</party>
      <state>${state}</state>
      <vote_cast>${cast}</vote_cast>
      <lis_member_id>${lis}</lis_member_id>
    </member>`

export const SENATE_VOTE_119_1_1 = `<?xml version="1.0" encoding="UTF-8"?>
<roll_call_vote>
  <congress>119</congress>
  <session>1</session>
  <congress_year>2025</congress_year>
  <vote_number>1</vote_number>
  <vote_date>February 10, 2025,  05:31 PM</vote_date>
  <modify_date>February 10, 2025,  06:02 PM</modify_date>
  <vote_question_text>On Passage of the Bill (S. 5 as Amended)</vote_question_text>
  <vote_document_text>A bill to require examples &amp; tests.</vote_document_text>
  <vote_result_text>Bill Passed (3-1)</vote_result_text>
  <question>On Passage of the Bill</question>
  <vote_title>S. 5 as amended; Senate Example Act</vote_title>
  <majority_requirement>1/2</majority_requirement>
  <vote_result>Bill Passed</vote_result>
  <document>
    <document_congress>119</document_congress>
    <document_type>S.</document_type>
    <document_number>5</document_number>
    <document_name>S. 5</document_name>
    <document_title>A bill to require examples &amp; tests.</document_title>
    <document_short_title><![CDATA[Senate Example Act]]></document_short_title>
  </document>
  <amendment>
    <amendment_number></amendment_number>
    <amendment_to_amendment_number></amendment_to_amendment_number>
    <amendment_to_amendment_to_amendment_number></amendment_to_amendment_to_amendment_number>
    <amendment_to_document_number></amendment_to_document_number>
    <amendment_to_document_short_title></amendment_to_document_short_title>
    <amendment_purpose></amendment_purpose>
  </amendment>
  <count>
    <yeas>3</yeas>
    <nays>1</nays>
    <present></present>
    <absent>1</absent>
  </count>
  <tie_breaker>
    <by_whom></by_whom>
    <tie_breaker_vote></tie_breaker_vote>
  </tie_breaker>
  <members>${[
    senateMember('Cantwell', 'Maria', 'D', 'WA', 'Yea', 'S275'),
    senateMember('Three', 'Senate', 'D', 'NY', 'Yea', 'S902'),
    senateMember('One', 'Senate', 'R', 'TX', 'Nay', 'S900'),
    senateMember('Two', 'Senate', 'R', 'OH', 'Yea', 'S901'),
    senateMember('Indy', 'Ann', 'I', 'VT', 'Not Voting', 'S999')
  ].join('')}
  </members>
</roll_call_vote>
`

export const SENATE_VOTE_119_1_2 = `<?xml version="1.0" encoding="UTF-8"?>
<roll_call_vote>
  <congress>119</congress>
  <session>1</session>
  <congress_year>2025</congress_year>
  <vote_number>2</vote_number>
  <vote_date>February 11, 2025,  11:15 AM</vote_date>
  <modify_date>February 11, 2025,  11:40 AM</modify_date>
  <vote_question_text>On the Amendment S.Amdt. 3 to S. 5</vote_question_text>
  <question>On the Amendment</question>
  <vote_result>Amendment Rejected</vote_result>
  <document>
    <document_congress>119</document_congress>
    <document_type>S.</document_type>
    <document_number>5</document_number>
    <document_name>S. 5</document_name>
  </document>
  <amendment>
    <amendment_number>S.Amdt. 3</amendment_number>
    <amendment_to_document_number>S. 5</amendment_to_document_number>
    <amendment_purpose>To add an example.</amendment_purpose>
  </amendment>
  <count>
    <yeas>1</yeas>
    <nays>3</nays>
    <present/>
    <absent>0</absent>
  </count>
  <members>${[
    senateMember('Cantwell', 'Maria', 'D', 'WA', 'Nay', 'S275'),
    senateMember('Three', 'Senate', 'D', 'NY', 'Yea', 'S902'),
    senateMember('One', 'Senate', 'R', 'TX', 'Nay', 'S900'),
    senateMember('Two', 'Senate', 'R', 'OH', 'Nay', 'S901')
  ].join('')}
  </members>
</roll_call_vote>
`

// Shapes of live www.senate.gov files (read December 2026), trimmed: element
// names, empty elements and text formats as published; members cut to a few.

const emptyAmendment = `
  <amendment>
    <amendment_number></amendment_number>
    <amendment_to_amendment_number></amendment_to_amendment_number>
    <amendment_to_amendment_to_amendment_number></amendment_to_amendment_to_amendment_number>
    <amendment_to_document_number></amendment_to_document_number>
    <amendment_to_document_short_title></amendment_to_document_short_title>
    <amendment_purpose>No Statement of Purpose on File.</amendment_purpose>
  </amendment>`

const senateDocument = (type: string, number: string, name: string, title: string) => `
  <document>
    <document_congress>119</document_congress>
    <document_type>${type}</document_type>
    <document_number>${number}</document_number>
    <document_name>${name}</document_name>
    <document_title>${title}</document_title>
    <document_short_title></document_short_title>
  </document>`

/** 119th Congress, 1st session, vote 372 (H.R. 1): 50-50, the Vice President broke the tie. */
export const SENATE_VOTE_TIE = `<?xml version="1.0" encoding="UTF-8"?>
<roll_call_vote>
  <congress>119</congress>
  <session>1</session>
  <congress_year>2025</congress_year>
  <vote_number>372</vote_number>
  <vote_date>July 1, 2025,  11:56 AM</vote_date>
  <modify_date>July 1, 2025,  01:02 PM</modify_date>
  <vote_question_text>On Passage of the Bill H.R. 1</vote_question_text>
  <vote_document_text>A bill to provide for reconciliation pursuant to title II of H. Con. Res. 14.</vote_document_text>
  <vote_result_text>Bill Passed (50-50, Vice President of the United States, voted Yea)</vote_result_text>
  <question>On Passage of the Bill</question>
  <vote_title>H.R. 1, as Amended</vote_title>
  <majority_requirement>1/2</majority_requirement>
  <vote_result>Bill Passed</vote_result>${senateDocument('H.R.', '1', 'H.R. 1', 'A bill to provide for reconciliation pursuant to title II of H. Con. Res. 14.')}${emptyAmendment}
  <count>
    <yeas>50</yeas>
    <nays>50</nays>
    <present></present>
    <absent></absent>
  </count>
  <tie_breaker>
    <by_whom>Vice President of the United States</by_whom>
    <tie_breaker_vote>Yea</tie_breaker_vote>
  </tie_breaker>
  <members>${[
    senateMember('Cantwell', 'Maria', 'D', 'WA', 'Nay', 'S275'),
    senateMember('One', 'Senate', 'R', 'TX', 'Yea', 'S900')
  ].join('')}
  </members>
</roll_call_vote>
`

/** 119th Congress, 2nd session, vote 225: nominations en bloc (74 in the file; two kept). */
export const SENATE_VOTE_EN_BLOC = `<?xml version="1.0" encoding="UTF-8"?>
<roll_call_vote>
  <congress>119</congress>
  <session>2</session>
  <congress_year>2026</congress_year>
  <vote_number>225</vote_number>
  <vote_date>August 7, 2026,  01:23 PM</vote_date>
  <modify_date>August 7, 2026,  02:33 PM</modify_date>
  <vote_question_text>On the Nomination PN961-1 and PN937-5</vote_question_text>
  <vote_document_text>Example Nominee, of Virginia, to be Deputy Secretary of the Treasury; and Other Nominee</vote_document_text>
  <vote_result_text>Nomination Confirmed (51-47)</vote_result_text>
  <question>On the Nomination</question>
  <vote_title>Confirmation: En Bloc nominations provided for under the provisions of S. Res. 817</vote_title>
  <majority_requirement>1/2</majority_requirement>
  <vote_result>Nomination Confirmed</vote_result>${senateDocument('PN', '961-1', 'PN961-1', 'Example Nominee, of Virginia, to be Deputy Secretary of the Treasury')}${emptyAmendment}${senateDocument('PN', '937-5', 'PN937-5', 'Other Nominee')}${emptyAmendment}
  <count>
    <yeas>51</yeas>
    <nays>47</nays>
    <present></present>
    <absent>2</absent>
  </count>
  <tie_breaker>
    <by_whom></by_whom>
    <tie_breaker_vote></tie_breaker_vote>
  </tie_breaker>
  <members>${[
    senateMember('Cantwell', 'Maria', 'D', 'WA', 'Nay', 'S275'),
    senateMember('One', 'Senate', 'R', 'TX', 'Yea', 'S900'),
    senateMember('Two', 'Senate', 'R', 'OH', 'Not Voting', 'S901')
  ].join('')}
  </members>
</roll_call_vote>
`

/**
 * En bloc votes on two bills: hypothetical (the en bloc votes seen live are on
 * nominations), to check that a vote on several measures links to none.
 */
export const SENATE_VOTE_EN_BLOC_BILLS = SENATE_VOTE_EN_BLOC
  .replace(/<document_type>PN<\/document_type>\s*<document_number>961-1/, '<document_type>S.</document_type><document_number>5')
  .replace(/<document_type>PN<\/document_type>\s*<document_number>937-5/, '<document_type>S.</document_type><document_number>6')

/** 119th Congress, 2nd session, vote 158: a motion on an amendment, whose <document> is the amendment. */
export const SENATE_VOTE_ON_AMENDMENT = `<?xml version="1.0" encoding="UTF-8"?>
<roll_call_vote>
  <congress>119</congress>
  <session>2</session>
  <congress_year>2026</congress_year>
  <vote_number>158</vote_number>
  <vote_date>June 5, 2026,  03:18 AM</vote_date>
  <modify_date>June 5, 2026,  09:40 AM</modify_date>
  <vote_question_text>On the Motion (Motion to Waive All Applicable Budgetary Discipline Re: Coons Amdt. No. 5457)</vote_question_text>
  <vote_document_text>To prohibit an example use of funds.</vote_document_text>
  <vote_result_text>Motion Rejected (54-45, 3/5 majority required)</vote_result_text>
  <question>On the Motion</question>
  <vote_title>Motion to Waive All Applicable Budgetary Discipline Re: Coons Amdt. No. 5457</vote_title>
  <majority_requirement>3/5</majority_requirement>
  <vote_result>Motion Rejected</vote_result>
  <document>
    <document_congress>119</document_congress>
    <document_type>S.Amdt.</document_type>
    <document_number></document_number>
    <document_name></document_name>
    <document_title></document_title>
    <document_short_title></document_short_title>
  </document>
  <amendment>
    <amendment_number>S.Amdt. 5457</amendment_number>
    <amendment_to_amendment_number>S.Amdt. 5453</amendment_to_amendment_number>
    <amendment_to_amendment_to_amendment_number></amendment_to_amendment_to_amendment_number>
    <amendment_to_document_number>S. 2</amendment_to_document_number>
    <amendment_to_document_short_title>No short title on file</amendment_to_document_short_title>
    <amendment_purpose>To prohibit an example use of funds.</amendment_purpose>
  </amendment>
  <count>
    <yeas>54</yeas>
    <nays>45</nays>
    <present></present>
    <absent>1</absent>
  </count>
  <tie_breaker>
    <by_whom></by_whom>
    <tie_breaker_vote></tie_breaker_vote>
  </tie_breaker>
  <members>${[
    senateMember('Cantwell', 'Maria', 'D', 'WA', 'Yea', 'S275'),
    senateMember('Indy', 'Ann', 'I', 'VT', 'Yea', 'S999')
  ].join('')}
  </members>
</roll_call_vote>
`

/** 119th Congress, 2nd session menu: an en bloc entry (matters inside <en_bloc>) and a regular one. */
export const SENATE_MENU_EN_BLOC = `<?xml version="1.0" encoding="UTF-8"?>
<vote_summary>
  <congress>119</congress>
  <session>2</session>
  <congress_year>2026</congress_year>
  <votes>
    <vote>
      <vote_number>00225</vote_number>
      <vote_date>07-Aug</vote_date>
      <en_bloc>
        <matter>
          <issue>PN961-1</issue>
          <question>On the Nomination</question>
          <result>Confirmed</result>
        </matter>
        <matter>
          <issue>PN937-5</issue>
          <question>On the Nomination</question>
          <result>Confirmed</result>
        </matter>
      </en_bloc>
      <vote_tally>
        <yeas>51</yeas>
        <nays>47</nays>
      </vote_tally>
      <title>Confirmation: En Bloc nominations provided for under the provisions of S. Res. 817</title>
    </vote>
    <vote>
      <vote_number>00158</vote_number>
      <vote_date>05-Jun</vote_date>
      <issue>S. 2</issue>
      <question>On the Motion <measure>S.Amdt. 5457</measure></question>
      <result>Rejected</result>
      <vote_tally>
        <yeas>54</yeas>
        <nays>45</nays>
      </vote_tally>
      <title>Motion to Waive All Applicable Budgetary Discipline Re: Coons Amdt. No. 5457</title>
    </vote>
  </votes>
</vote_summary>
`

/** www.senate.gov files by URL. */
export const SENATE_FILES: Record<string, string> = {
  'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml': SENATE_MENU_119_1,
  'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml': SENATE_VOTE_119_1_1,
  'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00002.xml': SENATE_VOTE_119_1_2
}

/**
 * A fetch for api.congress.gov that serves fixtures by path. List routes page by
 * offset/limit and filter by fromDateTime/toDateTime on updateDate, like the API.
 */
export function fakeCongressFetch(routes: Record<string, unknown>, lists: Record<string, { key: string, items: { updateDate: string }[] }> = {}) {
  const calls: string[] = []
  const headers: Record<string, string>[] = []
  const fetch = async (url: string, init: { headers: Record<string, string> }) => {
    const u = new URL(url)
    const path = u.pathname.replace(/^\/v3\//, '')
    calls.push(path + (u.searchParams.has('offset') ? `?offset=${u.searchParams.get('offset')}` : ''))
    headers.push(init.headers)
    const respond = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '4000' } })
    const list = lists[path]
    if (list) {
      const from = u.searchParams.get('fromDateTime')
      const to = u.searchParams.get('toDateTime')
      const t = (s: string) => new Date(s).getTime()
      const items = list.items
        .filter(i => (!from || t(i.updateDate) >= t(from)) && (!to || t(i.updateDate) <= t(to)))
        .sort((a, b) => t(a.updateDate) - t(b.updateDate))
      const offset = Number(u.searchParams.get('offset') ?? 0)
      const limit = Number(u.searchParams.get('limit') ?? 20)
      return respond({
        [list.key]: items.slice(offset, offset + limit),
        pagination: { count: items.length, ...(offset + limit < items.length ? { next: `${url}&offset=${offset + limit}` } : {}) }
      })
    }
    if (path in routes) return respond(routes[path])
    return respond({ error: `No fixture for ${path}` }, 404)
  }
  return { fetch, calls, headers }
}
