# State bill summaries

Which legislatures publish a neutral, staff-written summary of each bill, and how to pull it. Researched December 2026 from search copies of official pages, statutes and the Open States scrapers. The legislature hosts could not be opened directly from the research environment, so every row needs a direct check during ingest (step 5).

Neutral source = a nonpartisan legislative staff office. Sponsor memos, sponsor statements of intent, caucus staff analyses and committee-chair summaries are not used as summary sources.

## Summary

| Coverage | States |
|---|---|
| Every bill, nonpartisan staff (22) | AL, CA, CO, GA, IL, IN, IA, KY, LA, ME, MD, MO, NV, NH, OR, RI, TN, UT, VA, VT (introduced version only), WV (one-sentence note), WI |
| Only bills heard or reported in committee (14) | AZ (Senate), CT, FL, KS, MI, MN, NC, NJ, NM, OH, OK, SC, TX, WA |
| Enacted bills only (4) | MS, MT, ND, WY |
| No neutral summary (10) | AK, AR, DE, HI, ID, MA, NE, NY, PA, SD |

Bills without a neutral summary get the no-summary note (see PLAN.md, Decisions).

## By state

Conf. = confidence before direct verification.

| State | Summary (office) | Coverage | Machine access | Fiscal note (office) | Conf. |
|---|---|---|---|---|---|
| AL | Synopsis in bill text (Legislative Services Agency, Legal) | Every bill | Undocumented GraphQL `alaleg.gov/graphql`; parse PDF | LSA Fiscal Division | Med |
| AK | None. Sponsor statement and sectional analysis only | — | BASIS Public Service API (XML) | Executive agencies | Med |
| AZ | Senate Fact Sheet (Senate Research Staff). House Summary is majority-caucus staff, not used | Heard bills, per stage | Undocumented `apps.azleg.gov/api` | JLBC staff, some bills | Med |
| AR | None. Title and subtitle only | — | Scrape | DFA / BLR, some bills | Med-low |
| CA | Legislative Counsel's Digest in bill text | Every bill, every version | Official bulk `downloads.leginfo.legislature.ca.gov` (pubinfo zip) | Appropriations committee staff | High |
| CO | Bill Summary (Office of Legislative Legal Services) | Introduced and reengrossed | Scrape | Legislative Council Staff | Med-high |
| CT | OLR Bill Analysis (Office of Legislative Research) | Reported bills, per amendment | Bulk CSV `ftp.cga.ct.gov/pub/data` (analyses unconfirmed) | Office of Fiscal Analysis | Med-high |
| DE | None. Synopsis is sponsor-controlled | — | Undocumented JSON `legis.delaware.gov/json` | Controller General | Med-low |
| FL | Senate Bill Analysis and Fiscal Impact Statement; House staff analyses (committee staff) | Heard bills, per committee stop | Scrape | Same document | Med-high |
| GA | First Reader Summary (author unconfirmed); House Budget & Research Office summaries | Every bill; floor bills | Undocumented JSON `legis.ga.gov/api` | Dept. of Audits with OPB, on request | Low-med |
| HI | None. One-line description; committee reports are committee-written | — | Scrape `data.capitol.hawaii.gov` | None | Low |
| ID | None. Statement of Purpose is sponsor-written | — | Scrape, predictable PDF paths | Sponsor-written | Med-high |
| IL | Synopsis (Legislative Reference Bureau), plus amendment synopses | Every bill | Official FTP/bulk `ilga.gov/ftp` | Agencies, on request | Med |
| IN | Digest (Legislative Services Agency) | Every bill, per printing | Official API (MyIGA, key) | LSA Office of Fiscal and Management Analysis | Med |
| IA | Explanation in bill text (LSA Legal Services) | Every bill, per version | Scrape | LSA Fiscal Services | Med |
| KS | Supplemental Note (Kansas Legislative Research Department) | Reported bills, per version | Official KLISS REST API (notes unconfirmed) | Division of the Budget (executive) | Med |
| KY | Staff summary (Legislative Research Commission), plus amendment summaries | Every bill | Scrape | LRC local mandate; others on request | Med |
| LA | Digest (House Legislative Services; Senate staff) | Every bill, per version | Scrape | Legislative Fiscal Office | Med |
| ME | Summary in bill text (Revisor / OPLA) | Every bill and amendment | Scrape | Office of Fiscal and Program Review | Med |
| MD | Synopsis and Fiscal and Policy Note (Department of Legislative Services) | Every bill, revised | Scrape, predictable PDF paths | DLS | Med |
| MA | None. Committee-chair summaries | — | Undocumented `malegislature.gov/api` | Executive, bills over $100k | Med-low |
| MI | Bill analysis (House Fiscal Agency, Senate Fiscal Agency) | Heard bills, per version | Scrape PDFs (published automated-collection policy) | Same document | High |
| MN | Bill summary (House Research); Senate Counsel for some | Heard bills | Revisor XML API for status; scrape summaries | Agencies via MMB | High |
| MS | None per bill. End-of-session summaries of enacted laws | Enacted | Per-bill status XML | Agencies, limited | Med |
| MO | Bill summary (House Research; Senate Division of Research) | Every bill, per version | Official XML export `documents.house.mo.gov` | Oversight Division | High |
| MT | None per bill. Post-session review of enacted laws | Enacted | Scrape; Bill Explorer CSV | Governor's budget office (executive) | Med |
| NE | None. Statement of Intent is sponsor-written; committee statements unverified | — | Scrape | Legislative Fiscal Office | Med-low |
| NV | Legislative Counsel's Digest in bill text (LCB Legal) | Every bill, per reprint | Scrape NELIS | Agencies, consolidated by LCB | Med |
| NH | Analysis in bill text (Office of Legislative Services) | Every bill, amended analyses | Official bulk `gc.nh.gov/dynamicdatadump` | Legislative Budget Assistant | High |
| NJ | Committee statements (OLS). Bill-end Statement is the sponsor's, not used | Reported bills, per committee | Official downloads `njleg.gov/downloads` | OMB (executive); OLS estimates | Med-high |
| NM | Synopsis in Fiscal Impact Report (Legislative Finance Committee) | Many bills | Open directory listings `nmlegis.gov/Sessions/.../firs/` | Same document | Med |
| NY | None. Sponsor memos and a one-line summary | — | Official API, Open Legislation v3 (key) | Sponsor memo; statutory notes for some | Med-high |
| NC | Bill Summary (Legislative Analysis Division) | Committee bills, per edition | Official web services `webservices.ncleg.gov`; scrape PDFs | Fiscal Research Division | Med |
| ND | None per bill. Title summaries of enacted laws | Enacted | Official static JSON `ndlegis.gov/api` | Agencies | Med |
| OH | Bill analysis (Legislative Service Commission) | Heard bills, per version | Undocumented JSON `search-prod.lis.state.oh.us` | LSC | Med |
| OK | Bill summary (House Research staff; Senate staff); neutrality unconfirmed | Heard bills, per version | Scrape; site terms bar reverse-engineering; House summaries noncommercial reuse with credit | House fiscal staff | Low-med |
| OR | Digest in bill text (Legislative Counsel); Staff Measure Summary (LPRO) | Every bill; heard bills | Official OData API `api.oregonlegislature.gov` (acceptable-use agreement) | Legislative Fiscal Office, Legislative Revenue Office | High |
| PA | None. Co-sponsorship memos and caucus analyses | — | Official Bill History XML `legis.state.pa.us/Data` | Appropriations staff, partisan | Med |
| RI | Explanation by the Legislative Council in bill text | Every bill, per substitute | Scrape `webserver.rilegislature.gov` | Budget Office (executive), some bills | Med-high |
| SC | House Office of Research Legislative Update (weekly roll-up); one-line summary (author unconfirmed) | House bills at intro and action | Scrape | Revenue and Fiscal Affairs Office | Low-med |
| SD | None. Title only | — | Undocumented `mylrc.sdlegislature.gov/api` | LRC Fiscal and Program Analysis | Med |
| TN | Bill summary (Office of Legal Services), plus amendment summaries | Every bill | Scrape | Fiscal Review Committee staff | Med |
| TX | Bill analysis (House committee staff; Senate Research Center). Statement of Intent is the author's, not used. HRO floor analyses list arguments, not used | Heard bills, per version | Official FTP `ftp.legis.state.tx.us` | Legislative Budget Board | Med-high |
| UT | General Description and Highlighted Provisions in bill text (OLRGC) | Every bill and substitute | Official API `glen.le.utah.gov` (token) | Legislative Fiscal Analyst | High |
| VT | Statement of purpose in bill text (Legislative Counsel); Act Summaries | Introduced version only; enacted | Scrape | Joint Fiscal Office, some bills | Med |
| VA | Bill summary (Division of Legislative Services) | Every bill, per version | Official API (key) and CSV data files `lis.virginia.gov/data-files` | Dept. of Planning and Budget (executive) | Med-high |
| WA | Bill report / analysis (House OPR; Senate Committee Services) | Heard bills, per stage | Official web services `wslwebservices.leg.wa.gov` (no key) | OFM (executive) | High |
| WV | Purpose note in bill text (Legislative Services) | Every bill, per version | Scrape | Agencies (executive) | Med |
| WI | Analysis by the Legislative Reference Bureau in bill text | Every introduced bill | Scrape, predictable URLs | Agencies via DOA | Med-high |
| WY | Summary (Legislative Service Office) | Enacted only | Undocumented `lsoservice.wyoleg.gov/api` | LSO | Med-low |

## Aggregators

LegiScan (API and weekly datasets) and Open States / Plural (API v3, `abstracts` and `documents` on bills) mirror many of these texts and links. Useful for discovery and a single bill index; summary text still goes back to the state's own document for the source link and archive. Check each one's license before bulk use.

## Notes

- Fiscal notes come from the legislature in some states and the executive branch in others. Store the issuing office with every fiscal note.
- Licenses and terms to read before ingest: Oklahoma (site terms, House summary reuse), Oregon (API acceptable use), Utah, Indiana and Virginia (key terms).
- Hosts to allow for direct verification: the legislature domains listed above.
