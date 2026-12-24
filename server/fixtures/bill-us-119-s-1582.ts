/*
 * FIXTURE for the bills page design draft (docs/design-drafts/bills.md). Not live data.
 *
 * Real public records, taken by hand on Dec 22, 2026, because Congress and LDA data are not
 * loaded yet and the ingest hosts could not be reached from the drafting session:
 *  - roll calls: Senate LIS votes 119-1-240 and 119-1-318, House Clerk roll call 2025-200
 *    (House members are as the Clerk prints them, not yet joined to people, so no party per member)
 *  - lobbying: a sample of 37 LDA filings that name the GENIUS Act or its earlier numbers
 *    (S. 394, S. 919), sorted into the three tabs by hand by the rule on LobbyingVersion. The
 *    LDA search found 1,059 such filings in 2025-26; counts on the page come from this sample
 *  - LD-203 contributions: the PAC items of two organizations that lobbied on the bill (SIFMA,
 *    Coinbase), to senators who voted on roll call 318, from their 2025 LD-203 reports
 *  - actions: the bill status file (BILLSTATUS-119s1582.xml, govinfo), main steps only; roll calls
 *    262, 263 and 312 are on the timeline but their member votes are not in the fixture
 *  - summary: the Congressional Research Service summary of the public law version (code 49),
 *    exactly as published, copied from pac-track's own bill_documents table on Dec 24, 2026
 *  - senators' PAC money (pac_money): OTHER_POL_CMTE_CONTRIB from the FEC candidate summary file
 *    weball26 (downloaded Dec 23, 2026), matched by last name and state; House members are null
 *    because they are not joined to people in this fixture
 * Delete this file once the page reads from the database (bills, roll_calls, votes, lda_*).
 */
import type { BillPage } from '#shared/types/bill'

export const billFixture: BillPage = {
  jurisdiction: 'us',
  congress: 119,
  bill_type: 's',
  number: 1582,
  slug: 's-1582',
  label: 'S. 1582',
  short_title: 'GENIUS Act',
  title: 'Guiding and Establishing National Innovation for U.S. Stablecoins Act',
  status: 'enacted',
  public_law: 'Public Law 119-27',
  introduced_on: '2025-05-01',
  sponsor: {
    name: 'Bill Hagerty',
    party: 'REP',
    state: 'TN',
    slug: null
  },
  related_numbers: [
    'S. 394',
    'S. 919'
  ],
  issues: [],
  summary: {
    version: 'Public Law',
    version_code: '49',
    action_on: '2025-07-18',
    as_of: '2026-07-29',
    url: 'https://www.congress.gov/bill/119th-congress/senate-bill/1582/summary/49',
    text_html: '<p><strong>Guiding and Establishing National Innovation for U.S. Stablecoins Act or the GENIUS Act</strong></p><p>This act establishes a regulatory framework for payment&nbsp;stablecoins (digital assets which an issuer must redeem for a fixed value).</p><p>Under the act, only permitted issuers may issue a payment stablecoin for use by U.S. persons, subject to certain exceptions and safe harbors. Permitted issuers must be a subsidiary of an insured depository institution, a federal-qualified nonbank payment stablecoin issuer, or a state-qualified payment stablecoin issuer. Permitted issuers must be regulated by the appropriate federal or state regulator. Permitted issuers may choose federal or state regulation; however, state regulation is limited to those with a stablecoin issuance of $10 billion or less.</p><p>Permitted issuers must maintain reserves backing the stablecoin on a one-to-one basis using U.S. currency or other similarly liquid assets, as specified. Permitted issuers must also publicly disclose their redemption policy and publish monthly the details of their reserves.</p><p>The act specifies requirements for (1) reusing reserves; (2) providing safekeeping services for stablecoins; and (3) supervisory, examination, and enforcement authority over federal-qualified issuers.</p><p>The act allows foreign issuers of stablecoins to offer, sell, or make available in the United States stablecoins using digital asset service providers, subject to requirements, including a determination by the Department of Treasury that they are subject to comparable foreign regulations.</p><p>Under the act, permitted payment stablecoins are not considered securities or commodities under law. However, permitted issuers are subject to the Bank Secrecy Act for anti-money laundering and related purposes.</p><p>(Sec. 3) This section establishes that only payment&nbsp;stablecoin issuers permitted under this act are allowed to issue a payment stablecoin in the United States. Knowing violations of this requirement shall be subject to a fine of up to $1 million for each violation, up to 5 years imprisonment, or both.&nbsp;Treasury may issue regulations establishing limited safe harbors from this requirement that are consistent with the act\'s purposes, limited in scope, and apply to a de&nbsp;minimus volume of transactions.&nbsp;</p><p>Three years after the date of enactment, digital asset service providers are prohibited from offering or selling&nbsp;stablecoins that are not issued by permitted issuers. Providers are also prohibited from offering, selling, or otherwise making available in the United States a foreign-issued payment stablecoin, unless it complies with requirements provided in section 18 of the act.</p><p>(Sec. 4) This section establishes requirements for permitted issuers. Issuers must maintain reserves on a one-to-one basis. Reserves must be comprised of</p><ul><li>U.S. coins and currency;</li><li>demand deposits or shares at an insured depository institution;</li><li>certain Treasury acts, notes, or bonds;</li><li>money received under certain repurchase agreements or reverse repurchase agreements;</li><li>certain investment company securities and money market funds invested in certain approved assets on this list;</li><li>similarly liquid federal assets approved by regulators; or</li><li>certain listed reserves in tokenized forms.&nbsp;</li></ul><p>Issuers must comply with redemption requirements, such as establishing timely redemption procedures&nbsp;and disclosing such procedures and associated fees. Issuers must also report on the monthly composition of the issuer\'s reserves. These reports must be examined by a registered public accounting firm and certified by the chief executive officer and chief financial officer of the issuer.</p><p>The section prohibits the&nbsp;rehypothecation, or reuse, of reserves with limited exceptions.</p><p>Primary federal payment&nbsp;stablecoin regulators (federal regulators) and state payment stablecoin regulators (state regulators), where applicable, must issue regulations to implement capital requirements, liquidity reserve standards, reserve asset diversification standards, and risk management standards.</p><p>Issuers are subject to the anti-money laundering and&nbsp;counterterrorism requirements that are applicable to financial institutions.</p><p>The section sets forth requirements regarding activities of a permitted issuer, including by prohibiting issuers from providing services on the condition that a customer obtains an additional paid product or service from the issuer or a subsidiary.</p><p>Large issuers (those with more than $50 billion in consolidated total outstanding issuance) must publish an audited annual financial statement in accordance with generally accepted accounting principles.</p><p>The section prohibits a public nonfinancial services company from issuing payment stablecoins unless the company obtains unanimous approval from the Stablecoin Certification Review Committee.</p><p>A state qualified payment&nbsp;stablecoin issuer with a consolidated total outstanding issuance of not more than $10 billion may opt for state regulation if such regulation is substantially similar to the federal regulatory framework under this act. If the issuance exceeds that amount, the issuer must transition to federal regulation, receive a waiver from the federal regulator to remain under state regulation, or stop issuing&nbsp;stablecoins until the issuance is under the threshold.</p><p>(Sec. 5) This section establishes requirements for stablecoins issued by&nbsp;subsidiaries of insured depository institutions and certain entities chartered by the Office of the Comptroller of the Currency (OCC) to issue payment&nbsp;stablecoins. Federal regulators must establish an application process and a supervision framework for such entities.</p><p>The section sets forth requirements for the review of applications, explanations for denials, and an appeals process.</p><p>(Sec. 6) This section sets forth supervision, examination, and enforcement requirements for payment stablecoin issuers under federal supervision. The provisions include reporting on financial conditions, risk management, compliance with the act, and compliance with sanctions and anti-money laundering requirements. The section specifies that payment stablecoin issuers with less than $10 billion in consolidated total outstanding issuance are subject to federal supervision if they are not&nbsp;state qualified payment&nbsp;stablecoin issuers.</p><p>The section establishes civil penalties&nbsp;for violations of this act that are committed by those subject to federal supervision.</p><p>(Sec. 7) This section establishes state regulatory authority over issuers that qualify for and elect state regulation. The Federal Reserve Board may exercise enforcement authority over state issuers in unusual and exigent circumstances. The OCC must exercise enforcement authority over nonbank state issuers in these circumstances.</p><p>(Sec. 8) This section requires foreign issuers to comply with the terms of lawful orders to be allowed to offer, sell, or make available for trading a payment&nbsp;stablecoin in the United States. The section sets forth enforcement and appeal provisions. Treasury may waive the prohibition against the secondary trading of foreign payment&nbsp;stablecoins in the United States from noncompliant foreign issuers on a case-by-case basis if certain criteria are met.</p><p>(Sec. 9) Treasury must seek public comment regarding methods, techniques, or strategies for financial institutions to detect illicit activities involving digital assets and perform research and risk assessments on such methods, techniques, or strategies. Treasury must report their legislative recommendations to Congress and the Financial Crimes Enforcement Network must issue rules based on the results.</p><p>(Sec. 10) This section establishes requirements for custodial or safekeeping services for payment&nbsp;stablecoin reserves, collateral, and the private keys used to issue stablecoins. Among other requirements, such property must be separately accounted for and not comingled with other assets of the custodian.</p><p>(Sec. 11) This section addresses the treatment of payment stablecoins and stablecoin issuers in bankruptcy and insolvency proceedings, including their claim priority, conditions for an automatic stay, and the treatment of reserves as property of the estate.</p><p>Federal regulators must also report on topics regarding potential insolvency proceedings of issuers.</p><p>(Sec. 12) Federal regulators may, if determined necessary after an assessment, prescribe technical standards for issuers to promote compatibility and interoperability with other issuers and the broader digital finance system.</p><p>(Sec. 13) This section requires regulators to issue regulations to carry out the act, with federal and state regulators and Treasury coordinating as appropriate.</p><p>(Sec. 14) This section requires Treasury to study and report on nonpayment stablecoins, including endogenously collateralized payment stablecoins (a digital asset the originator of which has represented will be converted, redeemed, or repurchased for a fixed amount of monetary value and that relies solely on the value of another digital asset created or maintained by the same originator to maintain the fixed price).</p><p>(Sec. 15) This section requires federal regulators to annually report on payment&nbsp;stablecoin activity trends, the number of payment stablecoin issuer applicants, and the potential financial stability risks to the safety and soundness of the broader financial system posed by payment&nbsp;stablecoin activities.</p><p>(Sec. 16) This section defines authorities related to the act, such as by providing that the act does not limit the authority of a depository institution, credit union, national bank, or trust company to issue digital assets to represent deposits or shares.</p><p>Federal financial regulators may not require a financial institution to include certain digital assets held in its custody as a liability on financial statements or balance sheets.</p><p>(Sec. 17) This section establishes that payment stablecoins issued by permitted issuers are not securities or commodities under federal law.</p><p>(Sec. 18) This section provides an exception to the act\'s prohibition on foreign-issued payment stablecoins. For the exception to apply, foreign issuers must be subject to regulation and supervision by a foreign country that is comparable to the requirements under this act, as determined by Treasury. The foreign issuer must also be registered with the OCC, hold sufficient reserves in a U.S. financial institution (subject to exceptions), and the country where the issuer is domiciled must not be subject to U.S. sanctions.</p><p>The section sets forth requirements for Treasury\'s determination as to whether a foreign country has comparable regulatory and supervisory requirements, including the process of requesting a determination, the deadline for Treasury to render a decision, and the process by which Treasury may rescind a previous determination.</p><p>The section also sets forth OCC registration requirements.</p><p>Treasury may implement reciprocal or bilateral agreements between the United States and jurisdictions with comparable regulatory requirements.</p><p>(Sec. 19) This section requires certain federal employees to disclose holdings over $5,000 of permitted payment&nbsp;stablecoins as part of required financial disclosures.</p><p>(Sec. 20) The act takes effect on the earlier of (1) 18 months after the date of enactment, or (2) 120 days after federal regulators issue final regulations implementing the act.&nbsp;</p>'
  },
  actions: [
    {
      on: '2025-05-01',
      label: 'Introduced in the Senate and placed on the calendar',
      kind: 'introduced',
      chamber: 'upper',
      roll_number: null,
      roll_call_key: null
    },
    {
      on: '2025-05-08',
      label: 'Senate rejected cloture on the motion to proceed, 48–49',
      kind: 'vote',
      chamber: 'upper',
      roll_number: 240,
      roll_call_key: 'senate-119-1-240'
    },
    {
      on: '2025-05-19',
      label: 'Senate invoked cloture on the motion to proceed, 66–32',
      kind: 'vote',
      chamber: 'upper',
      roll_number: 262,
      roll_call_key: null
    },
    {
      on: '2025-05-21',
      label: 'Senate agreed to take up the bill, 69–31',
      kind: 'vote',
      chamber: 'upper',
      roll_number: 263,
      roll_call_key: null
    },
    {
      on: '2025-06-12',
      label: 'Senate invoked cloture on the bill as amended, 67–27',
      kind: 'vote',
      chamber: 'upper',
      roll_number: 312,
      roll_call_key: null
    },
    {
      on: '2025-06-17',
      label: 'Passed the Senate with an amendment, 68–30',
      kind: 'passed',
      chamber: 'upper',
      roll_number: 318,
      roll_call_key: 'senate-119-1-318'
    },
    {
      on: '2025-06-23',
      label: 'Received in the House and held at the desk',
      kind: 'other',
      chamber: 'lower',
      roll_number: null,
      roll_call_key: null
    },
    {
      on: '2025-07-16',
      label: 'House agreed to the rule for debate (H. Res. 580)',
      kind: 'other',
      chamber: 'lower',
      roll_number: null,
      roll_call_key: null
    },
    {
      on: '2025-07-17',
      label: 'Passed the House, 308–122',
      kind: 'passed',
      chamber: 'lower',
      roll_number: 200,
      roll_call_key: 'house-119-1-200'
    },
    {
      on: '2025-07-18',
      label: 'Signed by the President; became Public Law 119-27',
      kind: 'law',
      chamber: null,
      roll_number: null,
      roll_call_key: null
    }
  ],
  roll_calls: [
    {
      key: 'house-119-1-200',
      chamber: 'lower',
      session: '119-1',
      roll_number: 200,
      voted_on: '2025-07-17',
      question: 'On Passage',
      result: 'Passed',
      passage: true,
      yea: 308,
      nay: 122,
      present: 0,
      not_voting: 2,
      by_party: [
        {
          party: 'REP',
          yea: 206,
          nay: 12,
          present: 0,
          not_voting: 2
        },
        {
          party: 'DEM',
          yea: 102,
          nay: 110,
          present: 0,
          not_voting: 0
        }
      ],
      members: [
        {
          key: 'h-aderholt',
          name: 'Aderholt',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-aguilar',
          name: 'Aguilar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-alford',
          name: 'Alford',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-allen',
          name: 'Allen',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-amo',
          name: 'Amo',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-amodei-nv',
          name: 'Amodei (NV)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-arrington',
          name: 'Arrington',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-babin',
          name: 'Babin',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bacon',
          name: 'Bacon',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-baird',
          name: 'Baird',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-balderson',
          name: 'Balderson',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-barr',
          name: 'Barr',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-barrett',
          name: 'Barrett',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-baumgartner',
          name: 'Baumgartner',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bean-fl',
          name: 'Bean (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-begich',
          name: 'Begich',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bell',
          name: 'Bell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bentz',
          name: 'Bentz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bera',
          name: 'Bera',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bergman',
          name: 'Bergman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bice',
          name: 'Bice',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-biggs-sc',
          name: 'Biggs (SC)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bilirakis',
          name: 'Bilirakis',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-boebert',
          name: 'Boebert',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bost',
          name: 'Bost',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-boyle-pa',
          name: 'Boyle (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-brecheen',
          name: 'Brecheen',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bresnahan',
          name: 'Bresnahan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-brownley',
          name: 'Brownley',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-buchanan',
          name: 'Buchanan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-budzinski',
          name: 'Budzinski',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-burchett',
          name: 'Burchett',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-bynum',
          name: 'Bynum',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-calvert',
          name: 'Calvert',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-cammack',
          name: 'Cammack',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-carbajal',
          name: 'Carbajal',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-carey',
          name: 'Carey',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-carter-ga',
          name: 'Carter (GA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-carter-tx',
          name: 'Carter (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-cherfilus-mccormick',
          name: 'Cherfilus-McCormick',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ciscomani',
          name: 'Ciscomani',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-clark-ma',
          name: 'Clark (MA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-cline',
          name: 'Cline',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-clyde',
          name: 'Clyde',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-cole',
          name: 'Cole',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-collins',
          name: 'Collins',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-comer',
          name: 'Comer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-conaway',
          name: 'Conaway',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-correa',
          name: 'Correa',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-costa',
          name: 'Costa',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-craig',
          name: 'Craig',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-crank',
          name: 'Crank',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-crawford',
          name: 'Crawford',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-crenshaw',
          name: 'Crenshaw',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-crockett',
          name: 'Crockett',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-cuellar',
          name: 'Cuellar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-davis-nc',
          name: 'Davis (NC)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-de-la-cruz',
          name: 'De La Cruz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-delbene',
          name: 'DelBene',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-desjarlais',
          name: 'DesJarlais',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-diaz-balart',
          name: 'Diaz-Balart',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-donalds',
          name: 'Donalds',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-downing',
          name: 'Downing',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-dunn-fl',
          name: 'Dunn (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-edwards',
          name: 'Edwards',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ellzey',
          name: 'Ellzey',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-emmer',
          name: 'Emmer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-espaillat',
          name: 'Espaillat',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-estes',
          name: 'Estes',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-evans-co',
          name: 'Evans (CO)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ezell',
          name: 'Ezell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fallon',
          name: 'Fallon',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fedorchak',
          name: 'Fedorchak',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-feenstra',
          name: 'Feenstra',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fields',
          name: 'Fields',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-figures',
          name: 'Figures',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fine',
          name: 'Fine',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-finstad',
          name: 'Finstad',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fischbach',
          name: 'Fischbach',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fitzgerald',
          name: 'Fitzgerald',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fitzpatrick',
          name: 'Fitzpatrick',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fleischmann',
          name: 'Fleischmann',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-flood',
          name: 'Flood',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fong',
          name: 'Fong',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-foxx',
          name: 'Foxx',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-frankel-lois',
          name: 'Frankel, Lois',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-franklin-scott',
          name: 'Franklin, Scott',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-fry',
          name: 'Fry',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-garbarino',
          name: 'Garbarino',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-garcia-ca',
          name: 'Garcia (CA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gill-tx',
          name: 'Gill (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gillen',
          name: 'Gillen',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gimenez',
          name: 'Gimenez',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-golden-me',
          name: 'Golden (ME)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-goldman-ny',
          name: 'Goldman (NY)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-goldman-tx',
          name: 'Goldman (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gomez',
          name: 'Gomez',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gonzales-tony',
          name: 'Gonzales, Tony',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gonzalez-v',
          name: 'Gonzalez, V.',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gooden',
          name: 'Gooden',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-goodlander',
          name: 'Goodlander',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gosar',
          name: 'Gosar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gottheimer',
          name: 'Gottheimer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-graves',
          name: 'Graves',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-gray',
          name: 'Gray',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-grothman',
          name: 'Grothman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-guest',
          name: 'Guest',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-guthrie',
          name: 'Guthrie',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hageman',
          name: 'Hageman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hamadeh-az',
          name: 'Hamadeh (AZ)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-harder-ca',
          name: 'Harder (CA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-haridopolos',
          name: 'Haridopolos',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-harrigan',
          name: 'Harrigan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-harris-nc',
          name: 'Harris (NC)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-harshbarger',
          name: 'Harshbarger',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hern-ok',
          name: 'Hern (OK)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-higgins-la',
          name: 'Higgins (LA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hill-ar',
          name: 'Hill (AR)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-himes',
          name: 'Himes',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hinson',
          name: 'Hinson',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-horsford',
          name: 'Horsford',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-houchin',
          name: 'Houchin',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-houlahan',
          name: 'Houlahan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hudson',
          name: 'Hudson',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-huizenga',
          name: 'Huizenga',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hunt',
          name: 'Hunt',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-hurd-co',
          name: 'Hurd (CO)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-issa',
          name: 'Issa',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-jack',
          name: 'Jack',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-jackson-il',
          name: 'Jackson (IL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-jackson-tx',
          name: 'Jackson (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-james',
          name: 'James',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-jeffries',
          name: 'Jeffries',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-johnson-la',
          name: 'Johnson (LA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-johnson-sd',
          name: 'Johnson (SD)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-johnson-tx',
          name: 'Johnson (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-jordan',
          name: 'Jordan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-joyce-oh',
          name: 'Joyce (OH)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-joyce-pa',
          name: 'Joyce (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kamlager-dove',
          name: 'Kamlager-Dove',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kean',
          name: 'Kean',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kelly-il',
          name: 'Kelly (IL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kelly-ms',
          name: 'Kelly (MS)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kelly-pa',
          name: 'Kelly (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kennedy-ny',
          name: 'Kennedy (NY)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kennedy-ut',
          name: 'Kennedy (UT)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-khanna',
          name: 'Khanna',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kiggans-va',
          name: 'Kiggans (VA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kiley-ca',
          name: 'Kiley (CA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kim',
          name: 'Kim',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-knott',
          name: 'Knott',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-krishnamoorthi',
          name: 'Krishnamoorthi',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-kustoff',
          name: 'Kustoff',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lahood',
          name: 'LaHood',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lalota',
          name: 'LaLota',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lamalfa',
          name: 'LaMalfa',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-landsman',
          name: 'Landsman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-langworthy',
          name: 'Langworthy',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-larsen-wa',
          name: 'Larsen (WA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-latimer',
          name: 'Latimer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-latta',
          name: 'Latta',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lawler',
          name: 'Lawler',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lee-fl',
          name: 'Lee (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lee-nv',
          name: 'Lee (NV)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-letlow',
          name: 'Letlow',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-levin',
          name: 'Levin',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-liccardo',
          name: 'Liccardo',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lieu',
          name: 'Lieu',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lofgren',
          name: 'Lofgren',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-loudermilk',
          name: 'Loudermilk',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-lucas',
          name: 'Lucas',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-luna',
          name: 'Luna',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-luttrell',
          name: 'Luttrell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mace',
          name: 'Mace',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mackenzie',
          name: 'Mackenzie',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-magaziner',
          name: 'Magaziner',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-malliotakis',
          name: 'Malliotakis',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-maloy',
          name: 'Maloy',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mann',
          name: 'Mann',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mannion',
          name: 'Mannion',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mast',
          name: 'Mast',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-matsui',
          name: 'Matsui',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcbath',
          name: 'McBath',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mccaul',
          name: 'McCaul',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcclain',
          name: 'McClain',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcclain-delaney',
          name: 'McClain Delaney',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcclintock',
          name: 'McClintock',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mccormick',
          name: 'McCormick',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcdonald-rivet',
          name: 'McDonald Rivet',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcdowell',
          name: 'McDowell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcgarvey',
          name: 'McGarvey',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mcguire',
          name: 'McGuire',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-meeks',
          name: 'Meeks',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-menendez',
          name: 'Menendez',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-meng',
          name: 'Meng',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-messmer',
          name: 'Messmer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-meuser',
          name: 'Meuser',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-miller-il',
          name: 'Miller (IL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-miller-oh',
          name: 'Miller (OH)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-miller-wv',
          name: 'Miller (WV)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-miller-meeks',
          name: 'Miller-Meeks',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-mills',
          name: 'Mills',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-min',
          name: 'Min',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moolenaar',
          name: 'Moolenaar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moore-al',
          name: 'Moore (AL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moore-nc',
          name: 'Moore (NC)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moore-ut',
          name: 'Moore (UT)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moore-wv',
          name: 'Moore (WV)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moran',
          name: 'Moran',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moskowitz',
          name: 'Moskowitz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-moulton',
          name: 'Moulton',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-murphy',
          name: 'Murphy',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-nehls',
          name: 'Nehls',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-newhouse',
          name: 'Newhouse',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-norman',
          name: 'Norman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-nunn-ia',
          name: 'Nunn (IA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-obernolte',
          name: 'Obernolte',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ogles',
          name: 'Ogles',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-olszewski',
          name: 'Olszewski',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-onder',
          name: 'Onder',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-owens',
          name: 'Owens',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-palmer',
          name: 'Palmer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-panetta',
          name: 'Panetta',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-pappas',
          name: 'Pappas',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-patronis',
          name: 'Patronis',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-pelosi',
          name: 'Pelosi',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-perez',
          name: 'Perez',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-peters',
          name: 'Peters',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-pettersen',
          name: 'Pettersen',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-pfluger',
          name: 'Pfluger',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-pou',
          name: 'Pou',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-quigley',
          name: 'Quigley',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-reschenthaler',
          name: 'Reschenthaler',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-riley-ny',
          name: 'Riley (NY)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rogers-al',
          name: 'Rogers (AL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rogers-ky',
          name: 'Rogers (KY)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rose',
          name: 'Rose',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rouzer',
          name: 'Rouzer',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ruiz',
          name: 'Ruiz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rulli',
          name: 'Rulli',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-rutherford',
          name: 'Rutherford',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-ryan',
          name: 'Ryan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-salazar',
          name: 'Salazar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-scalise',
          name: 'Scalise',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-schmidt',
          name: 'Schmidt',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-schneider',
          name: 'Schneider',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-scholten',
          name: 'Scholten',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-schrier',
          name: 'Schrier',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-schweikert',
          name: 'Schweikert',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-self',
          name: 'Self',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-sessions',
          name: 'Sessions',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-sewell',
          name: 'Sewell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-sherrill',
          name: 'Sherrill',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-shreve',
          name: 'Shreve',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-simpson',
          name: 'Simpson',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-smith-mo',
          name: 'Smith (MO)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-smith-ne',
          name: 'Smith (NE)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-smith-nj',
          name: 'Smith (NJ)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-smucker',
          name: 'Smucker',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-sorensen',
          name: 'Sorensen',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-soto',
          name: 'Soto',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-spartz',
          name: 'Spartz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-stanton',
          name: 'Stanton',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-stauber',
          name: 'Stauber',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-stefanik',
          name: 'Stefanik',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-steil',
          name: 'Steil',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-steube',
          name: 'Steube',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-stevens',
          name: 'Stevens',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-strickland',
          name: 'Strickland',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-strong',
          name: 'Strong',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-stutzman',
          name: 'Stutzman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-subramanyam',
          name: 'Subramanyam',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-suozzi',
          name: 'Suozzi',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-swalwell',
          name: 'Swalwell',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-sykes',
          name: 'Sykes',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-taylor',
          name: 'Taylor',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-tenney',
          name: 'Tenney',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-thanedar',
          name: 'Thanedar',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-thompson-ca',
          name: 'Thompson (CA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-thompson-pa',
          name: 'Thompson (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-tiffany',
          name: 'Tiffany',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-timmons',
          name: 'Timmons',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-titus',
          name: 'Titus',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-torres-ny',
          name: 'Torres (NY)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-trahan',
          name: 'Trahan',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-tran',
          name: 'Tran',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-turner-oh',
          name: 'Turner (OH)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-valadao',
          name: 'Valadao',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-van-drew',
          name: 'Van Drew',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-van-duyne',
          name: 'Van Duyne',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-van-orden',
          name: 'Van Orden',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-vasquez',
          name: 'Vasquez',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-veasey',
          name: 'Veasey',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-vindman',
          name: 'Vindman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-wagner',
          name: 'Wagner',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-walberg',
          name: 'Walberg',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-wasserman-schultz',
          name: 'Wasserman Schultz',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-weber-tx',
          name: 'Weber (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-webster-fl',
          name: 'Webster (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-westerman',
          name: 'Westerman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-whitesides',
          name: 'Whitesides',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-wied',
          name: 'Wied',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-williams-tx',
          name: 'Williams (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-wilson-sc',
          name: 'Wilson (SC)',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-wittman',
          name: 'Wittman',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-womack',
          name: 'Womack',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-yakym',
          name: 'Yakym',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-zinke',
          name: 'Zinke',
          party: null,
          state: null,
          slug: null,
          position: 'yea',
          pac_money: null
        },
        {
          key: 'h-adams',
          name: 'Adams',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-ansari',
          name: 'Ansari',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-auchincloss',
          name: 'Auchincloss',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-balint',
          name: 'Balint',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-barragan',
          name: 'Barragán',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-beatty',
          name: 'Beatty',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-beyer',
          name: 'Beyer',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-biggs-az',
          name: 'Biggs (AZ)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-bishop',
          name: 'Bishop',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-bonamici',
          name: 'Bonamici',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-brown',
          name: 'Brown',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-burlison',
          name: 'Burlison',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-carson',
          name: 'Carson',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-carter-la',
          name: 'Carter (LA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-casar',
          name: 'Casar',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-case',
          name: 'Case',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-casten',
          name: 'Casten',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-castor-fl',
          name: 'Castor (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-castro-tx',
          name: 'Castro (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-chu',
          name: 'Chu',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-cisneros',
          name: 'Cisneros',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-clarke-ny',
          name: 'Clarke (NY)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-cleaver',
          name: 'Cleaver',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-cloud',
          name: 'Cloud',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-clyburn',
          name: 'Clyburn',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-cohen',
          name: 'Cohen',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-courtney',
          name: 'Courtney',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-crane',
          name: 'Crane',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-crow',
          name: 'Crow',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-davids-ks',
          name: 'Davids (KS)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-davidson',
          name: 'Davidson',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-davis-il',
          name: 'Davis (IL)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-dean-pa',
          name: 'Dean (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-degette',
          name: 'DeGette',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-delauro',
          name: 'DeLauro',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-deluzio',
          name: 'Deluzio',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-desaulnier',
          name: 'DeSaulnier',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-dexter',
          name: 'Dexter',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-dingell',
          name: 'Dingell',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-doggett',
          name: 'Doggett',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-elfreth',
          name: 'Elfreth',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-escobar',
          name: 'Escobar',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-evans-pa',
          name: 'Evans (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-fletcher',
          name: 'Fletcher',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-foster',
          name: 'Foster',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-foushee',
          name: 'Foushee',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-friedman',
          name: 'Friedman',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-frost',
          name: 'Frost',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-fulcher',
          name: 'Fulcher',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-garamendi',
          name: 'Garamendi',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-garcia-il',
          name: 'García (IL)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-garcia-tx',
          name: 'Garcia (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-green-al-tx',
          name: 'Green, Al (TX)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-greene-ga',
          name: 'Greene (GA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-griffith',
          name: 'Griffith',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-harris-md',
          name: 'Harris (MD)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-hayes',
          name: 'Hayes',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-hoyer',
          name: 'Hoyer',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-hoyle-or',
          name: 'Hoyle (OR)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-huffman',
          name: 'Huffman',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-ivey',
          name: 'Ivey',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-jacobs',
          name: 'Jacobs',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-jayapal',
          name: 'Jayapal',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-johnson-ga',
          name: 'Johnson (GA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-kaptur',
          name: 'Kaptur',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-keating',
          name: 'Keating',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-larson-ct',
          name: 'Larson (CT)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-lee-pa',
          name: 'Lee (PA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-leger-fernandez',
          name: 'Leger Fernandez',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-lynch',
          name: 'Lynch',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mcbride',
          name: 'McBride',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mcclellan',
          name: 'McClellan',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mccollum',
          name: 'McCollum',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mcgovern',
          name: 'McGovern',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mciver',
          name: 'McIver',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mfume',
          name: 'Mfume',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-moore-wi',
          name: 'Moore (WI)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-morelle',
          name: 'Morelle',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-morrison',
          name: 'Morrison',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mrvan',
          name: 'Mrvan',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-mullin',
          name: 'Mullin',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-nadler',
          name: 'Nadler',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-neal',
          name: 'Neal',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-neguse',
          name: 'Neguse',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-norcross',
          name: 'Norcross',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-ocasio-cortez',
          name: 'Ocasio-Cortez',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-omar',
          name: 'Omar',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-pallone',
          name: 'Pallone',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-perry',
          name: 'Perry',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-pingree',
          name: 'Pingree',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-pocan',
          name: 'Pocan',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-pressley',
          name: 'Pressley',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-ramirez',
          name: 'Ramirez',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-randall',
          name: 'Randall',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-raskin',
          name: 'Raskin',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-rivas',
          name: 'Rivas',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-ross',
          name: 'Ross',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-roy',
          name: 'Roy',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-salinas',
          name: 'Salinas',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-sanchez',
          name: 'Sánchez',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-scanlon',
          name: 'Scanlon',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-schakowsky',
          name: 'Schakowsky',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-scott-va',
          name: 'Scott (VA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-scott-austin',
          name: 'Scott, Austin',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-scott-david',
          name: 'Scott, David',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-sherman',
          name: 'Sherman',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-simon',
          name: 'Simon',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-smith-wa',
          name: 'Smith (WA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-stansbury',
          name: 'Stansbury',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-takano',
          name: 'Takano',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-thompson-ms',
          name: 'Thompson (MS)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-tlaib',
          name: 'Tlaib',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-tokuda',
          name: 'Tokuda',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-tonko',
          name: 'Tonko',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-torres-ca',
          name: 'Torres (CA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-underwood',
          name: 'Underwood',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-vargas',
          name: 'Vargas',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-velazquez',
          name: 'Velázquez',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-waters',
          name: 'Waters',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-watson-coleman',
          name: 'Watson Coleman',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-williams-ga',
          name: 'Williams (GA)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-wilson-fl',
          name: 'Wilson (FL)',
          party: null,
          state: null,
          slug: null,
          position: 'nay',
          pac_money: null
        },
        {
          key: 'h-green-tn',
          name: 'Green (TN)',
          party: null,
          state: null,
          slug: null,
          position: 'not_voting',
          pac_money: null
        },
        {
          key: 'h-massie',
          name: 'Massie',
          party: null,
          state: null,
          slug: null,
          position: 'not_voting',
          pac_money: null
        }
      ],
      source_url: 'https://clerk.house.gov/evs/2025/roll200',
      as_of: '2026-12-22'
    },
    {
      key: 'senate-119-1-318',
      chamber: 'upper',
      session: '119-1',
      roll_number: 318,
      voted_on: '2025-06-17',
      question: 'On Passage of the Bill (S. 1582, As Amended)',
      result: 'Bill Passed',
      passage: true,
      yea: 68,
      nay: 30,
      present: 0,
      not_voting: 2,
      by_party: [
        {
          party: 'REP',
          yea: 50,
          nay: 2,
          present: 0,
          not_voting: 1
        },
        {
          party: 'DEM',
          yea: 18,
          nay: 26,
          present: 0,
          not_voting: 1
        },
        {
          party: 'IND',
          yea: 0,
          nay: 2,
          present: 0,
          not_voting: 0
        }
      ],
      members: [
        {
          key: 'alsobrooks-md',
          name: 'Alsobrooks',
          party: 'DEM',
          state: 'MD',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 519750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MD00327'
          }
        },
        {
          key: 'baldwin-wi',
          name: 'Baldwin',
          party: 'DEM',
          state: 'WI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 230658.4,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2WI00219'
          }
        },
        {
          key: 'banks-in',
          name: 'Banks',
          party: 'REP',
          state: 'IN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 593769.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4IN00196'
          }
        },
        {
          key: 'barrasso-wy',
          name: 'Barrasso',
          party: 'REP',
          state: 'WY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 427749.33,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6WY00068'
          }
        },
        {
          key: 'bennet-co',
          name: 'Bennet',
          party: 'DEM',
          state: 'CO',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 24500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0CO00211'
          }
        },
        {
          key: 'blackburn-tn',
          name: 'Blackburn',
          party: 'REP',
          state: 'TN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 132500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8TN00337'
          }
        },
        {
          key: 'blumenthal-ct',
          name: 'Blumenthal',
          party: 'DEM',
          state: 'CT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 112000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0CT00177'
          }
        },
        {
          key: 'blunt-rochester-de',
          name: 'Blunt Rochester',
          party: 'DEM',
          state: 'DE',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 354000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4DE00060'
          }
        },
        {
          key: 'booker-nj',
          name: 'Booker',
          party: 'DEM',
          state: 'NJ',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 518516.47,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4NJ00185'
          }
        },
        {
          key: 'boozman-ar',
          name: 'Boozman',
          party: 'REP',
          state: 'AR',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 302200.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AR00150'
          }
        },
        {
          key: 'britt-al',
          name: 'Britt',
          party: 'REP',
          state: 'AL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 490500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2AL00145'
          }
        },
        {
          key: 'budd-nc',
          name: 'Budd',
          party: 'REP',
          state: 'NC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 338750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NC00505'
          }
        },
        {
          key: 'cantwell-wa',
          name: 'Cantwell',
          party: 'DEM',
          state: 'WA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 0.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8WA00194'
          }
        },
        {
          key: 'capito-wv',
          name: 'Capito',
          party: 'REP',
          state: 'WV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2114437.02,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4WV00159'
          }
        },
        {
          key: 'cassidy-la',
          name: 'Cassidy',
          party: 'REP',
          state: 'LA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1739509.52,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4LA00107'
          }
        },
        {
          key: 'collins-me',
          name: 'Collins',
          party: 'REP',
          state: 'ME',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1728203.75,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6ME00159'
          }
        },
        {
          key: 'coons-de',
          name: 'Coons',
          party: 'DEM',
          state: 'DE',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1724186.74,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0DE00092'
          }
        },
        {
          key: 'cornyn-tx',
          name: 'Cornyn',
          party: 'REP',
          state: 'TX',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1479731.99,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S2TX00106'
          }
        },
        {
          key: 'cortez-masto-nv',
          name: 'Cortez Masto',
          party: 'DEM',
          state: 'NV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 321135.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6NV00200'
          }
        },
        {
          key: 'cotton-ar',
          name: 'Cotton',
          party: 'REP',
          state: 'AR',
          slug: null,
          position: 'not_voting',
          pac_money: {
            cycle: 2026,
            from_pacs: 1412350.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4AR00103'
          }
        },
        {
          key: 'cramer-nd',
          name: 'Cramer',
          party: 'REP',
          state: 'ND',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 234000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8ND00120'
          }
        },
        {
          key: 'crapo-id',
          name: 'Crapo',
          party: 'REP',
          state: 'ID',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 417000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8ID00027'
          }
        },
        {
          key: 'cruz-tx',
          name: 'Cruz',
          party: 'REP',
          state: 'TX',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 538050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2TX00312'
          }
        },
        {
          key: 'curtis-ut',
          name: 'Curtis',
          party: 'REP',
          state: 'UT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 454500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4UT00282'
          }
        },
        {
          key: 'daines-mt',
          name: 'Daines',
          party: 'REP',
          state: 'MT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1352050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MT00096'
          }
        },
        {
          key: 'duckworth-il',
          name: 'Duckworth',
          party: 'DEM',
          state: 'IL',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 170300.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IL00292'
          }
        },
        {
          key: 'durbin-il',
          name: 'Durbin',
          party: 'DEM',
          state: 'IL',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 7000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IL00151'
          }
        },
        {
          key: 'ernst-ia',
          name: 'Ernst',
          party: 'REP',
          state: 'IA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 637250.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4IA00129'
          }
        },
        {
          key: 'fetterman-pa',
          name: 'Fetterman',
          party: 'DEM',
          state: 'PA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 40500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6PA00274'
          }
        },
        {
          key: 'fischer-ne',
          name: 'Fischer',
          party: 'REP',
          state: 'NE',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 399154.16,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NE00094'
          }
        },
        {
          key: 'gallego-az',
          name: 'Gallego',
          party: 'DEM',
          state: 'AZ',
          slug: 'ruben-gallego',
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 503162.83,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4AZ00139'
          }
        },
        {
          key: 'gillibrand-ny',
          name: 'Gillibrand',
          party: 'DEM',
          state: 'NY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 198193.49,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0NY00410'
          }
        },
        {
          key: 'graham-sc',
          name: 'Graham',
          party: 'REP',
          state: 'SC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 739473.68,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0SC00149'
          }
        },
        {
          key: 'grassley-ia',
          name: 'Grassley',
          party: 'REP',
          state: 'IA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 71500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0IA00028'
          }
        },
        {
          key: 'hagerty-tn',
          name: 'Hagerty',
          party: 'REP',
          state: 'TN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1883000.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0TN00169'
          }
        },
        {
          key: 'hassan-nh',
          name: 'Hassan',
          party: 'DEM',
          state: 'NH',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 654880.77,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6NH00091'
          }
        },
        {
          key: 'hawley-mo',
          name: 'Hawley',
          party: 'REP',
          state: 'MO',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 31450.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MO00160'
          }
        },
        {
          key: 'heinrich-nm',
          name: 'Heinrich',
          party: 'DEM',
          state: 'NM',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 506421.39,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NM00088'
          }
        },
        {
          key: 'hickenlooper-co',
          name: 'Hickenlooper',
          party: 'DEM',
          state: 'CO',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1124795.77,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0CO00575'
          }
        },
        {
          key: 'hirono-hi',
          name: 'Hirono',
          party: 'DEM',
          state: 'HI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 54500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2HI00106'
          }
        },
        {
          key: 'hoeven-nd',
          name: 'Hoeven',
          party: 'REP',
          state: 'ND',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 207050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0ND00093'
          }
        },
        {
          key: 'husted-oh',
          name: 'Husted',
          party: 'REP',
          state: 'OH',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2870860.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6OH00304'
          }
        },
        {
          key: 'hyde-smith-ms',
          name: 'Hyde-Smith',
          party: 'REP',
          state: 'MS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1386155.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8MS00261'
          }
        },
        {
          key: 'johnson-wi',
          name: 'Johnson',
          party: 'REP',
          state: 'WI',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 40000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0WI00197'
          }
        },
        {
          key: 'justice-wv',
          name: 'Justice',
          party: 'REP',
          state: 'WV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 38750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4WV00332'
          }
        },
        {
          key: 'kaine-va',
          name: 'Kaine',
          party: 'DEM',
          state: 'VA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 151504.02,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2VA00142'
          }
        },
        {
          key: 'kelly-az',
          name: 'Kelly',
          party: 'DEM',
          state: 'AZ',
          slug: null,
          position: 'not_voting',
          pac_money: {
            cycle: 2026,
            from_pacs: 35750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AZ00350'
          }
        },
        {
          key: 'kennedy-la',
          name: 'Kennedy',
          party: 'REP',
          state: 'LA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 120100.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4LA00065'
          }
        },
        {
          key: 'kim-nj',
          name: 'Kim',
          party: 'DEM',
          state: 'NJ',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 77505.01,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4NJ00466'
          }
        },
        {
          key: 'king-me',
          name: 'King',
          party: 'IND',
          state: 'ME',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 34500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2ME00109'
          }
        },
        {
          key: 'klobuchar-mn',
          name: 'Klobuchar',
          party: 'DEM',
          state: 'MN',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 159000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6MN00267'
          }
        },
        {
          key: 'lankford-ok',
          name: 'Lankford',
          party: 'REP',
          state: 'OK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 397750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4OK00232'
          }
        },
        {
          key: 'lee-ut',
          name: 'Lee',
          party: 'REP',
          state: 'UT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 264974.61,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0UT00165'
          }
        },
        {
          key: 'lujan-nm',
          name: 'Lujan',
          party: 'DEM',
          state: 'NM',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2196046.09,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0NM00058'
          }
        },
        {
          key: 'lummis-wy',
          name: 'Lummis',
          party: 'REP',
          state: 'WY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 697132.24,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0WY00137'
          }
        },
        {
          key: 'markey-ma',
          name: 'Markey',
          party: 'DEM',
          state: 'MA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 733540.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4MA00028'
          }
        },
        {
          key: 'marshall-ks',
          name: 'Marshall',
          party: 'REP',
          state: 'KS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2032775.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0KS00315'
          }
        },
        {
          key: 'mcconnell-ky',
          name: 'McConnell',
          party: 'REP',
          state: 'KY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 15000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2KY00012'
          }
        },
        {
          key: 'mccormick-pa',
          name: 'McCormick',
          party: 'REP',
          state: 'PA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 779750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2PA00661'
          }
        },
        {
          key: 'merkley-or',
          name: 'Merkley',
          party: 'DEM',
          state: 'OR',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 612645.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8OR00207'
          }
        },
        {
          key: 'moody-fl',
          name: 'Moody',
          party: 'REP',
          state: 'FL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2575500.0,
            as_of: '2026-12-03',
            source: 'FEC file weball26, candidate S6FL00640'
          }
        },
        {
          key: 'moran-ks',
          name: 'Moran',
          party: 'REP',
          state: 'KS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 404450.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0KS00091'
          }
        },
        {
          key: 'moreno-oh',
          name: 'Moreno',
          party: 'REP',
          state: 'OH',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 307871.32,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4OH00192'
          }
        },
        {
          key: 'mullin-ok',
          name: 'Mullin',
          party: 'REP',
          state: 'OK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1098238.12,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2OK00186'
          }
        },
        {
          key: 'murkowski-ak',
          name: 'Murkowski',
          party: 'REP',
          state: 'AK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 376800.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4AK00099'
          }
        },
        {
          key: 'murphy-ct',
          name: 'Murphy',
          party: 'DEM',
          state: 'CT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 0.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2CT00132'
          }
        },
        {
          key: 'murray-wa',
          name: 'Murray',
          party: 'DEM',
          state: 'WA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 338200.01,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2WA00189'
          }
        },
        {
          key: 'ossoff-ga',
          name: 'Ossoff',
          party: 'DEM',
          state: 'GA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1131217.12,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8GA00180'
          }
        },
        {
          key: 'padilla-ca',
          name: 'Padilla',
          party: 'DEM',
          state: 'CA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 196005.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2CA00955'
          }
        },
        {
          key: 'paul-ky',
          name: 'Paul',
          party: 'REP',
          state: 'KY',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 100546.15,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0KY00156'
          }
        },
        {
          key: 'peters-mi',
          name: 'Peters',
          party: 'DEM',
          state: 'MI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 9500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MI00355'
          }
        },
        {
          key: 'reed-ri',
          name: 'Reed',
          party: 'DEM',
          state: 'RI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1449350.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6RI00163'
          }
        },
        {
          key: 'ricketts-ne',
          name: 'Ricketts',
          party: 'REP',
          state: 'NE',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2032380.93,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6NE00129'
          }
        },
        {
          key: 'risch-id',
          name: 'Risch',
          party: 'REP',
          state: 'ID',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1179530.6,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8ID00092'
          }
        },
        {
          key: 'rosen-nv',
          name: 'Rosen',
          party: 'DEM',
          state: 'NV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 263500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8NV00156'
          }
        },
        {
          key: 'rounds-sd',
          name: 'Rounds',
          party: 'REP',
          state: 'SD',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1756700.01,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4SD00049'
          }
        },
        {
          key: 'sanders-vt',
          name: 'Sanders',
          party: 'IND',
          state: 'VT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 27.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4VT00033'
          }
        },
        {
          key: 'schatz-hi',
          name: 'Schatz',
          party: 'DEM',
          state: 'HI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 454947.21,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4HI00136'
          }
        },
        {
          key: 'schiff-ca',
          name: 'Schiff',
          party: 'DEM',
          state: 'CA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 79401.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4CA00555'
          }
        },
        {
          key: 'schmitt-mo',
          name: 'Schmitt',
          party: 'REP',
          state: 'MO',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 270000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MO00544'
          }
        },
        {
          key: 'schumer-ny',
          name: 'Schumer',
          party: 'DEM',
          state: 'NY',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 162875.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8NY00082'
          }
        },
        {
          key: 'scott-fl',
          name: 'Scott',
          party: 'REP',
          state: 'FL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 108687.18,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8FL00273'
          }
        },
        {
          key: 'scott-sc',
          name: 'Scott',
          party: 'REP',
          state: 'SC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 241800.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4SC00240'
          }
        },
        {
          key: 'shaheen-nh',
          name: 'Shaheen',
          party: 'DEM',
          state: 'NH',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 54526.58,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0NH00219'
          }
        },
        {
          key: 'sheehy-mt',
          name: 'Sheehy',
          party: 'REP',
          state: 'MT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 502125.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MT00183'
          }
        },
        {
          key: 'slotkin-mi',
          name: 'Slotkin',
          party: 'DEM',
          state: 'MI',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 37500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MI00470'
          }
        },
        {
          key: 'smith-mn',
          name: 'Smith',
          party: 'DEM',
          state: 'MN',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 23000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MN00578'
          }
        },
        {
          key: 'sullivan-ak',
          name: 'Sullivan',
          party: 'REP',
          state: 'AK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2412538.81,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4AK00214'
          }
        },
        {
          key: 'thune-sd',
          name: 'Thune',
          party: 'REP',
          state: 'SD',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 849000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2SD00068'
          }
        },
        {
          key: 'tillis-nc',
          name: 'Tillis',
          party: 'REP',
          state: 'NC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1483500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4NC00162'
          }
        },
        {
          key: 'tuberville-al',
          name: 'Tuberville',
          party: 'REP',
          state: 'AL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 127500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AL00230'
          }
        },
        {
          key: 'van-hollen-md',
          name: 'Van Hollen',
          party: 'DEM',
          state: 'MD',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 84240.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6MD03441'
          }
        },
        {
          key: 'warner-va',
          name: 'Warner',
          party: 'DEM',
          state: 'VA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2619240.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6VA00093'
          }
        },
        {
          key: 'warnock-ga',
          name: 'Warnock',
          party: 'DEM',
          state: 'GA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 91500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0GA00559'
          }
        },
        {
          key: 'warren-ma',
          name: 'Warren',
          party: 'DEM',
          state: 'MA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 25000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MA00170'
          }
        },
        {
          key: 'welch-vt',
          name: 'Welch',
          party: 'DEM',
          state: 'VT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 45000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2VT00235'
          }
        },
        {
          key: 'whitehouse-ri',
          name: 'Whitehouse',
          party: 'DEM',
          state: 'RI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 60440.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6RI00221'
          }
        },
        {
          key: 'wicker-ms',
          name: 'Wicker',
          party: 'REP',
          state: 'MS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 138500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MS00196'
          }
        },
        {
          key: 'wyden-or',
          name: 'Wyden',
          party: 'DEM',
          state: 'OR',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 372500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6OR00110'
          }
        },
        {
          key: 'young-in',
          name: 'Young',
          party: 'REP',
          state: 'IN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 748785.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IN00191'
          }
        }
      ],
      source_url: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00318.htm',
      as_of: '2026-12-22'
    },
    {
      key: 'senate-119-1-240',
      chamber: 'upper',
      session: '119-1',
      roll_number: 240,
      voted_on: '2025-05-08',
      question: 'On Cloture on the Motion to Proceed (Motion to Invoke Cloture: Motion to proceed to S. 1582)',
      result: 'Cloture on the Motion to Proceed Rejected',
      passage: false,
      yea: 48,
      nay: 49,
      present: 0,
      not_voting: 3,
      by_party: [
        {
          party: 'REP',
          yea: 48,
          nay: 3,
          present: 0,
          not_voting: 2
        },
        {
          party: 'DEM',
          yea: 0,
          nay: 44,
          present: 0,
          not_voting: 1
        },
        {
          party: 'IND',
          yea: 0,
          nay: 2,
          present: 0,
          not_voting: 0
        }
      ],
      members: [
        {
          key: 'alsobrooks-md',
          name: 'Alsobrooks',
          party: 'DEM',
          state: 'MD',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 519750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MD00327'
          }
        },
        {
          key: 'baldwin-wi',
          name: 'Baldwin',
          party: 'DEM',
          state: 'WI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 230658.4,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2WI00219'
          }
        },
        {
          key: 'banks-in',
          name: 'Banks',
          party: 'REP',
          state: 'IN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 593769.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4IN00196'
          }
        },
        {
          key: 'barrasso-wy',
          name: 'Barrasso',
          party: 'REP',
          state: 'WY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 427749.33,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6WY00068'
          }
        },
        {
          key: 'bennet-co',
          name: 'Bennet',
          party: 'DEM',
          state: 'CO',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 24500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0CO00211'
          }
        },
        {
          key: 'blackburn-tn',
          name: 'Blackburn',
          party: 'REP',
          state: 'TN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 132500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8TN00337'
          }
        },
        {
          key: 'blumenthal-ct',
          name: 'Blumenthal',
          party: 'DEM',
          state: 'CT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 112000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0CT00177'
          }
        },
        {
          key: 'blunt-rochester-de',
          name: 'Blunt Rochester',
          party: 'DEM',
          state: 'DE',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 354000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4DE00060'
          }
        },
        {
          key: 'booker-nj',
          name: 'Booker',
          party: 'DEM',
          state: 'NJ',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 518516.47,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4NJ00185'
          }
        },
        {
          key: 'boozman-ar',
          name: 'Boozman',
          party: 'REP',
          state: 'AR',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 302200.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AR00150'
          }
        },
        {
          key: 'britt-al',
          name: 'Britt',
          party: 'REP',
          state: 'AL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 490500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2AL00145'
          }
        },
        {
          key: 'budd-nc',
          name: 'Budd',
          party: 'REP',
          state: 'NC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 338750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NC00505'
          }
        },
        {
          key: 'cantwell-wa',
          name: 'Cantwell',
          party: 'DEM',
          state: 'WA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 0.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8WA00194'
          }
        },
        {
          key: 'capito-wv',
          name: 'Capito',
          party: 'REP',
          state: 'WV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2114437.02,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4WV00159'
          }
        },
        {
          key: 'cassidy-la',
          name: 'Cassidy',
          party: 'REP',
          state: 'LA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1739509.52,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4LA00107'
          }
        },
        {
          key: 'collins-me',
          name: 'Collins',
          party: 'REP',
          state: 'ME',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1728203.75,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6ME00159'
          }
        },
        {
          key: 'coons-de',
          name: 'Coons',
          party: 'DEM',
          state: 'DE',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1724186.74,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0DE00092'
          }
        },
        {
          key: 'cornyn-tx',
          name: 'Cornyn',
          party: 'REP',
          state: 'TX',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1479731.99,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S2TX00106'
          }
        },
        {
          key: 'cortez-masto-nv',
          name: 'Cortez Masto',
          party: 'DEM',
          state: 'NV',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 321135.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6NV00200'
          }
        },
        {
          key: 'cotton-ar',
          name: 'Cotton',
          party: 'REP',
          state: 'AR',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1412350.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4AR00103'
          }
        },
        {
          key: 'cramer-nd',
          name: 'Cramer',
          party: 'REP',
          state: 'ND',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 234000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8ND00120'
          }
        },
        {
          key: 'crapo-id',
          name: 'Crapo',
          party: 'REP',
          state: 'ID',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 417000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8ID00027'
          }
        },
        {
          key: 'cruz-tx',
          name: 'Cruz',
          party: 'REP',
          state: 'TX',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 538050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2TX00312'
          }
        },
        {
          key: 'curtis-ut',
          name: 'Curtis',
          party: 'REP',
          state: 'UT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 454500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4UT00282'
          }
        },
        {
          key: 'daines-mt',
          name: 'Daines',
          party: 'REP',
          state: 'MT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1352050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MT00096'
          }
        },
        {
          key: 'duckworth-il',
          name: 'Duckworth',
          party: 'DEM',
          state: 'IL',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 170300.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IL00292'
          }
        },
        {
          key: 'durbin-il',
          name: 'Durbin',
          party: 'DEM',
          state: 'IL',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 7000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IL00151'
          }
        },
        {
          key: 'ernst-ia',
          name: 'Ernst',
          party: 'REP',
          state: 'IA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 637250.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4IA00129'
          }
        },
        {
          key: 'fetterman-pa',
          name: 'Fetterman',
          party: 'DEM',
          state: 'PA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 40500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6PA00274'
          }
        },
        {
          key: 'fischer-ne',
          name: 'Fischer',
          party: 'REP',
          state: 'NE',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 399154.16,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NE00094'
          }
        },
        {
          key: 'gallego-az',
          name: 'Gallego',
          party: 'DEM',
          state: 'AZ',
          slug: 'ruben-gallego',
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 503162.83,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4AZ00139'
          }
        },
        {
          key: 'gillibrand-ny',
          name: 'Gillibrand',
          party: 'DEM',
          state: 'NY',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 198193.49,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0NY00410'
          }
        },
        {
          key: 'graham-sc',
          name: 'Graham',
          party: 'REP',
          state: 'SC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 739473.68,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0SC00149'
          }
        },
        {
          key: 'grassley-ia',
          name: 'Grassley',
          party: 'REP',
          state: 'IA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 71500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0IA00028'
          }
        },
        {
          key: 'hagerty-tn',
          name: 'Hagerty',
          party: 'REP',
          state: 'TN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1883000.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0TN00169'
          }
        },
        {
          key: 'hassan-nh',
          name: 'Hassan',
          party: 'DEM',
          state: 'NH',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 654880.77,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6NH00091'
          }
        },
        {
          key: 'hawley-mo',
          name: 'Hawley',
          party: 'REP',
          state: 'MO',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 31450.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MO00160'
          }
        },
        {
          key: 'heinrich-nm',
          name: 'Heinrich',
          party: 'DEM',
          state: 'NM',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 506421.39,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2NM00088'
          }
        },
        {
          key: 'hickenlooper-co',
          name: 'Hickenlooper',
          party: 'DEM',
          state: 'CO',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1124795.77,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0CO00575'
          }
        },
        {
          key: 'hirono-hi',
          name: 'Hirono',
          party: 'DEM',
          state: 'HI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 54500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2HI00106'
          }
        },
        {
          key: 'hoeven-nd',
          name: 'Hoeven',
          party: 'REP',
          state: 'ND',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 207050.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0ND00093'
          }
        },
        {
          key: 'husted-oh',
          name: 'Husted',
          party: 'REP',
          state: 'OH',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2870860.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6OH00304'
          }
        },
        {
          key: 'hyde-smith-ms',
          name: 'Hyde-Smith',
          party: 'REP',
          state: 'MS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1386155.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8MS00261'
          }
        },
        {
          key: 'johnson-wi',
          name: 'Johnson',
          party: 'REP',
          state: 'WI',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 40000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0WI00197'
          }
        },
        {
          key: 'justice-wv',
          name: 'Justice',
          party: 'REP',
          state: 'WV',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 38750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4WV00332'
          }
        },
        {
          key: 'kaine-va',
          name: 'Kaine',
          party: 'DEM',
          state: 'VA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 151504.02,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2VA00142'
          }
        },
        {
          key: 'kelly-az',
          name: 'Kelly',
          party: 'DEM',
          state: 'AZ',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 35750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AZ00350'
          }
        },
        {
          key: 'kennedy-la',
          name: 'Kennedy',
          party: 'REP',
          state: 'LA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 120100.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4LA00065'
          }
        },
        {
          key: 'kim-nj',
          name: 'Kim',
          party: 'DEM',
          state: 'NJ',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 77505.01,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4NJ00466'
          }
        },
        {
          key: 'king-me',
          name: 'King',
          party: 'IND',
          state: 'ME',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 34500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2ME00109'
          }
        },
        {
          key: 'klobuchar-mn',
          name: 'Klobuchar',
          party: 'DEM',
          state: 'MN',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 159000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6MN00267'
          }
        },
        {
          key: 'lankford-ok',
          name: 'Lankford',
          party: 'REP',
          state: 'OK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 397750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4OK00232'
          }
        },
        {
          key: 'lee-ut',
          name: 'Lee',
          party: 'REP',
          state: 'UT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 264974.61,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0UT00165'
          }
        },
        {
          key: 'lujan-nm',
          name: 'Lujan',
          party: 'DEM',
          state: 'NM',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 2196046.09,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0NM00058'
          }
        },
        {
          key: 'lummis-wy',
          name: 'Lummis',
          party: 'REP',
          state: 'WY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 697132.24,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0WY00137'
          }
        },
        {
          key: 'markey-ma',
          name: 'Markey',
          party: 'DEM',
          state: 'MA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 733540.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4MA00028'
          }
        },
        {
          key: 'marshall-ks',
          name: 'Marshall',
          party: 'REP',
          state: 'KS',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2032775.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S0KS00315'
          }
        },
        {
          key: 'mcconnell-ky',
          name: 'McConnell',
          party: 'REP',
          state: 'KY',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 15000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2KY00012'
          }
        },
        {
          key: 'mccormick-pa',
          name: 'McCormick',
          party: 'REP',
          state: 'PA',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 779750.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2PA00661'
          }
        },
        {
          key: 'merkley-or',
          name: 'Merkley',
          party: 'DEM',
          state: 'OR',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 612645.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8OR00207'
          }
        },
        {
          key: 'moody-fl',
          name: 'Moody',
          party: 'REP',
          state: 'FL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2575500.0,
            as_of: '2026-12-03',
            source: 'FEC file weball26, candidate S6FL00640'
          }
        },
        {
          key: 'moran-ks',
          name: 'Moran',
          party: 'REP',
          state: 'KS',
          slug: null,
          position: 'not_voting',
          pac_money: {
            cycle: 2026,
            from_pacs: 404450.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0KS00091'
          }
        },
        {
          key: 'moreno-oh',
          name: 'Moreno',
          party: 'REP',
          state: 'OH',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 307871.32,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4OH00192'
          }
        },
        {
          key: 'mullin-ok',
          name: 'Mullin',
          party: 'REP',
          state: 'OK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1098238.12,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2OK00186'
          }
        },
        {
          key: 'murkowski-ak',
          name: 'Murkowski',
          party: 'REP',
          state: 'AK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 376800.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4AK00099'
          }
        },
        {
          key: 'murphy-ct',
          name: 'Murphy',
          party: 'DEM',
          state: 'CT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 0.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2CT00132'
          }
        },
        {
          key: 'murray-wa',
          name: 'Murray',
          party: 'DEM',
          state: 'WA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 338200.01,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2WA00189'
          }
        },
        {
          key: 'ossoff-ga',
          name: 'Ossoff',
          party: 'DEM',
          state: 'GA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1131217.12,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8GA00180'
          }
        },
        {
          key: 'padilla-ca',
          name: 'Padilla',
          party: 'DEM',
          state: 'CA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 196005.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2CA00955'
          }
        },
        {
          key: 'paul-ky',
          name: 'Paul',
          party: 'REP',
          state: 'KY',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 100546.15,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0KY00156'
          }
        },
        {
          key: 'peters-mi',
          name: 'Peters',
          party: 'DEM',
          state: 'MI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 9500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MI00355'
          }
        },
        {
          key: 'reed-ri',
          name: 'Reed',
          party: 'DEM',
          state: 'RI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 1449350.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6RI00163'
          }
        },
        {
          key: 'ricketts-ne',
          name: 'Ricketts',
          party: 'REP',
          state: 'NE',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2032380.93,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6NE00129'
          }
        },
        {
          key: 'risch-id',
          name: 'Risch',
          party: 'REP',
          state: 'ID',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1179530.6,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S8ID00092'
          }
        },
        {
          key: 'rosen-nv',
          name: 'Rosen',
          party: 'DEM',
          state: 'NV',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 263500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8NV00156'
          }
        },
        {
          key: 'rounds-sd',
          name: 'Rounds',
          party: 'REP',
          state: 'SD',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1756700.01,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4SD00049'
          }
        },
        {
          key: 'sanders-vt',
          name: 'Sanders',
          party: 'IND',
          state: 'VT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 27.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4VT00033'
          }
        },
        {
          key: 'schatz-hi',
          name: 'Schatz',
          party: 'DEM',
          state: 'HI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 454947.21,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4HI00136'
          }
        },
        {
          key: 'schiff-ca',
          name: 'Schiff',
          party: 'DEM',
          state: 'CA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 79401.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4CA00555'
          }
        },
        {
          key: 'schmitt-mo',
          name: 'Schmitt',
          party: 'REP',
          state: 'MO',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 270000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MO00544'
          }
        },
        {
          key: 'schumer-ny',
          name: 'Schumer',
          party: 'DEM',
          state: 'NY',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 162875.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8NY00082'
          }
        },
        {
          key: 'scott-fl',
          name: 'Scott',
          party: 'REP',
          state: 'FL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 108687.18,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8FL00273'
          }
        },
        {
          key: 'scott-sc',
          name: 'Scott',
          party: 'REP',
          state: 'SC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 241800.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4SC00240'
          }
        },
        {
          key: 'shaheen-nh',
          name: 'Shaheen',
          party: 'DEM',
          state: 'NH',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 54526.58,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0NH00219'
          }
        },
        {
          key: 'sheehy-mt',
          name: 'Sheehy',
          party: 'REP',
          state: 'MT',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 502125.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MT00183'
          }
        },
        {
          key: 'slotkin-mi',
          name: 'Slotkin',
          party: 'DEM',
          state: 'MI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 37500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4MI00470'
          }
        },
        {
          key: 'smith-mn',
          name: 'Smith',
          party: 'DEM',
          state: 'MN',
          slug: null,
          position: 'not_voting',
          pac_money: {
            cycle: 2026,
            from_pacs: 23000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MN00578'
          }
        },
        {
          key: 'sullivan-ak',
          name: 'Sullivan',
          party: 'REP',
          state: 'AK',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 2412538.81,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S4AK00214'
          }
        },
        {
          key: 'thune-sd',
          name: 'Thune',
          party: 'REP',
          state: 'SD',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 849000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2SD00068'
          }
        },
        {
          key: 'tillis-nc',
          name: 'Tillis',
          party: 'REP',
          state: 'NC',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 1483500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S4NC00162'
          }
        },
        {
          key: 'tuberville-al',
          name: 'Tuberville',
          party: 'REP',
          state: 'AL',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 127500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0AL00230'
          }
        },
        {
          key: 'van-hollen-md',
          name: 'Van Hollen',
          party: 'DEM',
          state: 'MD',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 84240.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6MD03441'
          }
        },
        {
          key: 'warner-va',
          name: 'Warner',
          party: 'DEM',
          state: 'VA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 2619240.0,
            as_of: '2026-11-23',
            source: 'FEC file weball26, candidate S6VA00093'
          }
        },
        {
          key: 'warnock-ga',
          name: 'Warnock',
          party: 'DEM',
          state: 'GA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 91500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S0GA00559'
          }
        },
        {
          key: 'warren-ma',
          name: 'Warren',
          party: 'DEM',
          state: 'MA',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 25000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2MA00170'
          }
        },
        {
          key: 'welch-vt',
          name: 'Welch',
          party: 'DEM',
          state: 'VT',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 45000.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S2VT00235'
          }
        },
        {
          key: 'whitehouse-ri',
          name: 'Whitehouse',
          party: 'DEM',
          state: 'RI',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 60440.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6RI00221'
          }
        },
        {
          key: 'wicker-ms',
          name: 'Wicker',
          party: 'REP',
          state: 'MS',
          slug: null,
          position: 'not_voting',
          pac_money: {
            cycle: 2026,
            from_pacs: 138500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S8MS00196'
          }
        },
        {
          key: 'wyden-or',
          name: 'Wyden',
          party: 'DEM',
          state: 'OR',
          slug: null,
          position: 'nay',
          pac_money: {
            cycle: 2026,
            from_pacs: 372500.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6OR00110'
          }
        },
        {
          key: 'young-in',
          name: 'Young',
          party: 'REP',
          state: 'IN',
          slug: null,
          position: 'yea',
          pac_money: {
            cycle: 2026,
            from_pacs: 748785.0,
            as_of: '2026-09-30',
            source: 'FEC file weball26, candidate S6IN00191'
          }
        }
      ],
      source_url: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00240.htm',
      as_of: '2026-12-22'
    }
  ],
  lobbying: {
    list: [
      {
        filing_uuid: '7d26c969-6a83-4377-90ef-93d4bf948480',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Capitol Asset Strategies',
        client: 'WisdomTree Digital Management, Inc.',
        income: null,
        expenses: null,
        issue_codes: [
          'BAN',
          'FIN',
          'SCI',
          'TAX'
        ],
        description: null,
        posted_on: '2025-03-06',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'd0eefc5c-ba50-4426-a056-6697b449d9b2',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Rulon & White Governance Strategies',
        client: 'GIFDA',
        income: null,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-01',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'f50b8135-ed93-430f-91b6-338a94d5f6c4',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Terrapin Strategy, Inc',
        client: 'Satoshi Action Fund',
        income: null,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: null,
        posted_on: '2025-04-08',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'ea0ff98a-20cf-4a2d-8038-15da0908553b',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Exodus Movement, Inc.',
        client: 'Exodus Movement, Inc.',
        income: null,
        expenses: 70000,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-09',
        superseded: true,
        version: 'earlier'
      },
      {
        filing_uuid: '124074f4-8bf5-4285-9236-785469a54ed9',
        filing_type: '1A',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Exodus Movement, Inc.',
        client: 'Exodus Movement, Inc.',
        income: null,
        expenses: 70000,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-09',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '33b0c7b1-3f68-40bf-9348-c99bcc562e8f',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Uniswap Labs',
        client: 'Uniswap Labs',
        income: null,
        expenses: 90000,
        issue_codes: [
          'FIN'
        ],
        description: null,
        posted_on: '2025-04-10',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'e926b820-bcce-4d04-a7a6-c85e2ffd2b59',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Securities Industry and Financial Markets Association',
        client: 'Securities Industry and Financial Markets Association',
        income: null,
        expenses: 1890000,
        issue_codes: [
          'BAN',
          'CDT'
        ],
        description: null,
        posted_on: '2025-04-11',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '2ad3cd32-c1a7-4b24-939f-5d5f69bc27b1',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Crypto Council for Innovation',
        client: 'Crypto Council for Innovation',
        income: null,
        expenses: 128000,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-14',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'ba8dff00-285a-4909-9ae0-01768d46cc56',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Financial Services Forum',
        client: 'Financial Services Forum',
        income: null,
        expenses: 960000,
        issue_codes: [
          'FIN'
        ],
        description: null,
        posted_on: '2025-04-15',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '3c759011-7351-45d9-bf0c-8b2f10ad52f5',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Cornerstone Government Affairs, Inc.',
        client: 'Mayer Brown LLP obo Circle Internet Financial, Inc.',
        income: 50000,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-15',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '48a668ac-9ed3-419b-ad22-f2f9309157cc',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Cornerstone Government Affairs, Inc.',
        client: 'Stripe, Inc.',
        income: 60000,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: null,
        posted_on: '2025-04-15',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '9beeca5f-74bd-4012-8957-7053df57e67a',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'Porterfield, Fettig & Sears, LLC',
        client: 'Coinbase, Inc.',
        income: 60000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'Issues related to the storage and trading of digital assets; S.394, the GENIUS Act.',
        posted_on: '2025-04-17',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'b147a9b7-8fc4-47e4-837f-6e262e7807b6',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'American Bankers Association',
        client: 'American Bankers Association',
        income: null,
        expenses: 1730000,
        issue_codes: [
          'BAN'
        ],
        description: 'S. 394, the GENIUS Act of 2025',
        posted_on: '2025-04-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '54de24da-838a-4ee7-bc22-fe0e78e9946b',
        filing_type: 'Q1',
        filing_year: 2025,
        quarter: 1,
        registrant: 'theGroup DC, LLC',
        client: 'Coinbase, Inc.',
        income: 90000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S. 394, GENIUS Act of 2025',
        posted_on: '2025-04-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '4e994af8-776c-42c7-b7d8-02ebee844a29',
        filing_type: 'Q2',
        filing_year: 2025,
        quarter: 2,
        registrant: 'Franklin Square Group, LLC',
        client: 'Coinbase, Inc.',
        income: 80000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S. 1582, GENIUS Act',
        posted_on: '2025-07-20',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'db808f52-562a-4265-9ed3-2e0396717ed2',
        filing_type: 'Q2',
        filing_year: 2025,
        quarter: 2,
        registrant: 'American Bankers Association',
        client: 'American Bankers Association',
        income: null,
        expenses: 1960000,
        issue_codes: [
          'BAN'
        ],
        description: 'S. 394/ S.919, Guiding and Establishing National Innovation for U.S. Stablecoins Act (GENIUS)',
        posted_on: '2025-07-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '6648bec8-4899-46e9-b0ae-1f7550e08082',
        filing_type: 'Q2',
        filing_year: 2025,
        quarter: 2,
        registrant: 'Porterfield, Fettig & Sears, LLC',
        client: 'Coinbase, Inc.',
        income: 60000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S.394, the GENIUS Act; H.R.3633, the Digital Asset Market Clarity Act of 2025.',
        posted_on: '2025-07-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '9eda72d2-92ee-441d-afb1-75554090b318',
        filing_type: 'Q2',
        filing_year: 2025,
        quarter: 2,
        registrant: 'theGroup DC, LLC',
        client: 'Coinbase, Inc.',
        income: 90000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S. 394, GENIUS Act of 2025',
        posted_on: '2025-07-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '62b9d917-e294-442f-ab76-7e210cac1487',
        filing_type: 'Q2',
        filing_year: 2025,
        quarter: 2,
        registrant: 'Coinbase, Inc.',
        client: 'Coinbase, Inc.',
        income: null,
        expenses: 970000,
        issue_codes: [
          'FIN'
        ],
        description: 'All Provisions of the bill S.394 - GENIUS Act of 2025',
        posted_on: '2025-07-21',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '22062928-4760-4de7-9228-27abcb53ac51',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Cogent Strategies LLC',
        client: 'Satoshi Action Fund',
        income: null,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'S.1582, GENIUS Act',
        posted_on: '2025-07-15',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'bce8dac1-249b-49b3-a5d0-c681e2635cf3',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 3,
        registrant: 'SmartContract Inc.',
        client: 'SmartContract Inc.',
        income: null,
        expenses: null,
        issue_codes: [
          'SCI',
          'TAX',
          'BAN',
          'FIN'
        ],
        description: 'S. 1582, GENIUS Act; H.R.3633, Digital Asset Market Clarity Act of 2025',
        posted_on: '2025-08-07',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: '61ee71b1-d3c6-40c0-9b2d-827086773e7a',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Capitol Asset Strategies',
        client: 'Ledger',
        income: 12500,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'S.1582 - Guiding and Establishing National Innovation for U.S. Stablecoins of 2025 (GENIUS Act)',
        posted_on: '2025-08-08',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: '9e9cd3cf-702a-4d20-8ffa-7f2d7ad4f09d',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Capitol Asset Strategies',
        client: 'Ava Labs, Inc.',
        income: null,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'S.394/S.1582 - GENIUS Act of 2025',
        posted_on: '2025-08-08',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: '2d357eab-84a1-4c5c-8a68-287642565efa',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Capitol Asset Strategies',
        client: 'Avalanche BVI, Inc.',
        income: null,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'S.1582/S.394 - GENIUS Act H.R.2392 - STABLE Act of 2025',
        posted_on: '2025-08-08',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'fa17c51c-4d82-45ff-9411-bd4b188731b2',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Capitol Asset Strategies',
        client: 'WisdomTree Digital Management, Inc.',
        income: 10000,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'in the Senate (e.g., the GENIUS Act (S.394/S.1582))',
        posted_on: '2025-08-08',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'b67a47ed-6612-4316-aedb-65c83eec0afa',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Capitol Asset Strategies',
        client: 'Metrika, Inc.',
        income: 10000,
        expenses: null,
        issue_codes: [
          'BAN'
        ],
        description: 'legislation S.1582/S.394 - GENIUS Act and H.R.2392 - STABLE Act of 2025',
        posted_on: '2025-08-08',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'ee70b9f8-4770-4d1a-9ce6-95789bf06d24',
        filing_type: 'RR',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Thorn Run Partners',
        client: 'WisdomTree Digital Management',
        income: null,
        expenses: null,
        issue_codes: [
          'FIN',
          'BAN',
          'TAX'
        ],
        description: 'OCC and Treasury rulemaking to implement GENIUS Act.',
        posted_on: '2025-08-09',
        superseded: false,
        version: 'after'
      },
      {
        filing_uuid: 'c833f894-4c19-4578-9677-cbffb2351c8e',
        filing_type: 'RA',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Payward Inc.',
        client: 'Payward Inc.',
        income: null,
        expenses: null,
        issue_codes: [
          'TAX',
          'BAN',
          'FIN'
        ],
        description: 'S.1582-Guiding and Establishing National Innovation for U.S. Stablecoins Act (GENIUS Act)',
        posted_on: '2025-08-12',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: 'a20f6406-11c2-47cc-aafa-8e5b80c7a86e',
        filing_type: 'Q3',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Chapman and Cutler LLP',
        client: 'Chamber of Digital Commerce d/b/a The Digital Chamber',
        income: 10000,
        expenses: null,
        issue_codes: [
          'BAN',
          'FIN',
          'CDT'
        ],
        description: 'S. 394 - GENIUS Act of 2025',
        posted_on: '2025-10-01',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '27b54d7b-c2b4-4933-97e1-46d95e46b898',
        filing_type: '3T',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Digital Sovereignty Alliance',
        client: 'Tron Blockchain and DAO',
        income: 20000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S.919, GENIUS Act of 2025, provisions relating to regulation of stablecoins.',
        posted_on: '2025-10-06',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '2d4b6479-94a1-4768-8b53-a8123a5efbed',
        filing_type: 'Q3',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Porterfield, Fettig & Sears, LLC',
        client: 'Coinbase, Inc.',
        income: 60000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S.394, the GENIUS Act; Digital Asset Market Structure legislation.',
        posted_on: '2025-10-20',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: 'cd774a46-ed18-4168-83c0-30c20c933dd0',
        filing_type: 'Q3',
        filing_year: 2025,
        quarter: 3,
        registrant: 'theGroup DC, LLC',
        client: 'Coinbase, Inc.',
        income: 90000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S. 394, GENIUS Act of 2025 Issues related to the regulation of digital assets',
        posted_on: '2025-10-20',
        superseded: false,
        version: 'earlier'
      },
      {
        filing_uuid: '043db8a4-c840-426a-a7f7-52f6272369a6',
        filing_type: 'Q3',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Coinbase, Inc.',
        client: 'Coinbase, Inc.',
        income: null,
        expenses: 770000,
        issue_codes: [
          'FIN'
        ],
        description: 'H.R. 3633: DIGITAL ASSET MARKET CLARITY ACT OF 2025; ALL PROVISIONS S.1582: GENIUS ACT',
        posted_on: '2025-10-20',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: '5a71861c-df36-420f-81c7-8ac6a484cb5d',
        filing_type: 'Q3',
        filing_year: 2025,
        quarter: 3,
        registrant: 'Franklin Square Group, LLC',
        client: 'Coinbase, Inc.',
        income: 80000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S. 1582, GENIUS Act; Discussion Draft of Responsible Financial Innovation Act of 2025',
        posted_on: '2025-10-20',
        superseded: false,
        version: 'current'
      },
      {
        filing_uuid: '9edd2501-2d42-4f7b-ba84-f40e6f7fe6ce',
        filing_type: 'Q4',
        filing_year: 2025,
        quarter: 4,
        registrant: 'Porterfield, Fettig & Sears, LLC',
        client: 'Coinbase, Inc.',
        income: 60000,
        expenses: null,
        issue_codes: [
          'FIN'
        ],
        description: 'S.394, the GENIUS Act; Digital Asset Market Structure legislation.',
        posted_on: '2026-01-20',
        superseded: false,
        version: 'after'
      },
      {
        filing_uuid: '7f6d38ba-495d-4da6-a42c-81806ec6373d',
        filing_type: 'Q4',
        filing_year: 2025,
        quarter: 4,
        registrant: 'Coinbase, Inc.',
        client: 'Coinbase, Inc.',
        income: null,
        expenses: 820000,
        issue_codes: [
          'SCI'
        ],
        description: 'GENERAL DISCUSSIONS RELATED TO P.L. 119-27 (S. 1582): GENIUS ACT',
        posted_on: '2026-01-20',
        superseded: true,
        version: 'after'
      },
      {
        filing_uuid: '312adc5d-ff85-4ae8-a640-722a003c29d6',
        filing_type: '4A',
        filing_year: 2025,
        quarter: 4,
        registrant: 'Coinbase, Inc.',
        client: 'Coinbase, Inc.',
        income: null,
        expenses: 820000,
        issue_codes: [
          'FIN'
        ],
        description: 'GENERAL DISCUSSIONS RELATED TO THE IMPLMENTATION OF P.L. 119-27 (S. 1582): GENIUS ACT',
        posted_on: '2026-01-20',
        superseded: false,
        version: 'after'
      }
    ],
    method: 'Filings whose lobbying activity names the bill or an earlier bill under the same name, from the LDA. Filings for periods after it became law, or that name the law or rulemaking under it, are counted under After it became law.',
    as_of: '2026-12-22',
    source: 'LDA API, filings search "GENIUS", 2025 and 2026'
  },
  contributions: [
    {
      key: '882c0acf-0',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'GALLEGO FOR ARIZONA',
      member_key: 'gallego-az',
      amount: 1000,
      contributed_on: '2025-02-06',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-1',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'SENATE EAGLE PAC',
      member_key: 'hagerty-tn',
      amount: 2000,
      contributed_on: '2025-02-13',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-2',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TEAM HAGERTY',
      member_key: 'hagerty-tn',
      amount: 5000,
      contributed_on: '2025-02-13',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-3',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TEAM HAGERTY',
      member_key: 'hagerty-tn',
      amount: 500,
      contributed_on: '2025-02-13',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-4',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'STEVE DAINES FOR MONTANA',
      member_key: 'daines-mt',
      amount: 2500,
      contributed_on: '2025-02-21',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-5',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TEXANS FOR SENATOR JOHN CORNYN INC.',
      member_key: 'cornyn-tx',
      amount: 1000,
      contributed_on: '2025-02-21',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-6',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'THOM TILLIS COMMITTEE',
      member_key: 'tillis-nc',
      amount: 1000,
      contributed_on: '2025-02-21',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-7',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'FRIENDS OF MARK WARNER',
      member_key: 'warner-va',
      amount: 4000,
      contributed_on: '2025-03-13',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-8',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'ROUNDS FOR SENATE',
      member_key: 'rounds-sd',
      amount: 2000,
      contributed_on: '2025-03-20',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-9',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TEXANS FOR SENATOR JOHN CORNYN INC.',
      member_key: 'cornyn-tx',
      amount: 1000,
      contributed_on: '2025-03-20',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-10',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'MAGGIE FOR NH',
      member_key: 'hassan-nh',
      amount: 1000,
      contributed_on: '2025-04-10',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-11',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'FRIENDS OF DAVE MCCORMICK',
      member_key: 'mccormick-pa',
      amount: 1000,
      contributed_on: '2025-04-18',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-12',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'GALLEGO FOR ARIZONA',
      member_key: 'gallego-az',
      amount: 1000,
      contributed_on: '2025-05-02',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-13',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'HICKENLOOPER FOR COLORADO',
      member_key: 'hickenlooper-co',
      amount: 2500,
      contributed_on: '2025-05-02',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-14',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TIM SCOTT FOR AMERICA',
      member_key: 'scott-sc',
      amount: 2500,
      contributed_on: '2025-05-02',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-15',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'CHRIS COONS FOR DELAWARE',
      member_key: 'coons-de',
      amount: 1000,
      contributed_on: '2025-05-08',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-16',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'THOM TILLIS COMMITTEE',
      member_key: 'tillis-nc',
      amount: 500,
      contributed_on: '2025-05-08',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-17',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'GILLIBRAND FOR SENATE',
      member_key: 'gillibrand-ny',
      amount: 1000,
      contributed_on: '2025-05-29',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-18',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'TOGETHER HOLDING OUR MAJORITY PAC',
      member_key: 'tillis-nc',
      amount: 2000,
      contributed_on: '2025-05-29',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-19',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'FORWARD TOGETHER PAC',
      member_key: 'warner-va',
      amount: 2000,
      contributed_on: '2025-06-04',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-20',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'HUSTED FOR SENATE',
      member_key: 'husted-oh',
      amount: 1500,
      contributed_on: '2025-06-04',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-21',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'MIKE CRAPO FOR US SENATE',
      member_key: 'crapo-id',
      amount: 1000,
      contributed_on: '2025-06-04',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-22',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'MOTOR CITY PAC',
      member_key: 'peters-mi',
      amount: 5000,
      contributed_on: '2025-06-04',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '882c0acf-23',
      organization: 'Securities Industry and Financial Markets Association',
      contributor: 'SECURITIES INDUSTRY AND FINANCIAL MARKETS ASSOCIATION PAC',
      payee: 'WARNOCK FOR GEORGIA',
      member_key: 'warnock-ga',
      amount: 2500,
      contributed_on: '2025-06-18',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-24',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'CHRIS COONS FOR DELAWARE',
      member_key: 'coons-de',
      amount: 1000,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-25',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'FRIENDS OF MARK WARNER',
      member_key: 'warner-va',
      amount: 1000,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-26',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'I GOT YOUR BACK PAC',
      member_key: 'blunt-rochester-de',
      amount: 1000,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-27',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'TEAM HAGERTY',
      member_key: 'hagerty-tn',
      amount: 2500,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-28',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'LUMMIS FOR WYOMING INC.',
      member_key: 'lummis-wy',
      amount: 2500,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-29',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'ALABAMA FIRST PAC',
      member_key: 'britt-al',
      amount: 1000,
      contributed_on: '2025-03-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-30',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'ALSOBROOKS FOR SENATE',
      member_key: 'alsobrooks-md',
      amount: 1000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-31',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'NEBRASKA SANDHILLS PAC',
      member_key: 'fischer-ne',
      amount: 1000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-32',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'OFF THE SIDELINES PAC',
      member_key: 'gillibrand-ny',
      amount: 2000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-33',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'JUNTOS PAC',
      member_key: 'gallego-az',
      amount: 1000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-34',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'JONI FOR IOWA',
      member_key: 'ernst-ia',
      amount: 2000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: '486e59d7-35',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC',
      payee: 'BABYDOG\'S ALMOST HEAVEN PAC',
      member_key: 'justice-wv',
      amount: 1000,
      contributed_on: '2025-06-25',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      as_of: '2025-07-24'
    },
    {
      key: 'a9c734ce-36',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC (COINBASE INNOVATION PAC)',
      payee: 'TURQUOISE PAC',
      member_key: 'lujan-nm',
      amount: 2000,
      contributed_on: '2025-09-24',
      filing_uuid: 'a9c734ce-13d1-4fc1-9076-eba92dc392ac',
      as_of: '2026-01-30'
    },
    {
      key: 'a9c734ce-37',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC (COINBASE INNOVATION PAC)',
      payee: 'BOOZMAN FOR ARKANSAS',
      member_key: 'boozman-ar',
      amount: 1000,
      contributed_on: '2025-12-09',
      filing_uuid: 'a9c734ce-13d1-4fc1-9076-eba92dc392ac',
      as_of: '2026-01-30'
    },
    {
      key: 'a9c734ce-38',
      organization: 'Coinbase, Inc.',
      contributor: 'COINBASE, INC. INNOVATION PAC (COINBASE INNOVATION PAC)',
      payee: 'ROUNDS FOR SENATE',
      member_key: 'rounds-sd',
      amount: 1000,
      contributed_on: '2025-12-09',
      filing_uuid: 'a9c734ce-13d1-4fc1-9076-eba92dc392ac',
      as_of: '2026-01-30'
    }
  ],
  contribution_reports: [
    {
      organization: 'Securities Industry and Financial Markets Association',
      filing_uuid: '882c0acf-76ac-419b-a079-c80a7ee27dc8',
      period: '2025 mid-year',
      as_of: '2025-07-24'
    },
    {
      organization: 'Coinbase, Inc.',
      filing_uuid: '486e59d7-3798-4f66-b42b-be12f8cfe683',
      period: '2025 mid-year',
      as_of: '2025-07-24'
    },
    {
      organization: 'Coinbase, Inc.',
      filing_uuid: 'a9c734ce-13d1-4fc1-9076-eba92dc392ac',
      period: '2025 year-end',
      as_of: '2026-01-30'
    }
  ],
  documents: [
    {
      kind: 'cbo_estimate',
      title: 'CBO cost estimate: S. 1582, GENIUS Act, as passed by the Senate on June 17, 2025',
      published_on: '2025-07-11',
      url: 'https://www.cbo.gov/system/files/2025-07/s1582.pdf'
    },
    {
      kind: 'crs_report',
      title: 'CRS Insight IN12553: The GENIUS Act',
      published_on: '2025-05-19',
      url: 'https://www.congress.gov/crs_external_products/IN/PDF/IN12553/IN12553.1.pdf'
    },
    {
      kind: 'bill_text',
      title: 'Bill text, engrossed in the Senate',
      published_on: '2025-06-17',
      url: 'https://www.govinfo.gov/bulkdata/BILLS/119/1/s/BILLS-119s1582es.xml'
    },
    {
      kind: 'public_law',
      title: 'Public Law 119-27',
      published_on: '2025-07-18',
      url: 'https://www.congress.gov/119/plaws/publ27/PLAW-119publ27.htm'
    }
  ],
  sections: ['overview', 'figures', 'timeline', 'votes', 'lobbyist_money', 'voter_pac_money', 'lobbying', 'sources'],
  source_url: 'https://www.congress.gov/bill/119th-congress/senate-bill/1582',
  status_url: 'https://www.govinfo.gov/bulkdata/BILLSTATUS/119/s/BILLSTATUS-119s1582.xml',
  as_of: '2026-12-16'
}
