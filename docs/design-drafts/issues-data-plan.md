# Issues data plan

Status: Jaiden's plan, Dec 22, 2026, given on a voice call and relayed in summary (his words on it: "everything is
fine except the UI"). Written down here so the pages and the database can be built toward it. Not built yet.

## Primary goal

Keep "Unavailable" to as few spots as possible, at all times. In Jaiden's words: "one of the primary goals that
I have in mind is for those unavailable statuses... to be as limited as possible, at all times." So the rolling
research runs continuously in the background, works first on the spots that show "Unavailable" (a candidate and
topic with no position yet), and tracks coverage: how many candidate and topic pairs have a position, overall
and per race, so gaps are visible and shrinking.

## The plan

1. **Readers suggest topics.** Anyone can suggest an issue they care about. The list of topics grows from
   these suggestions rather than being fixed.
2. **Similar topics merge into one bucket.** Suggestions that mean the same thing become one topic. For
   example, "abortion" and "women's reproductive health rights" are one topic. A person (for example AOC) is
   not a topic.
3. **Research fills in positions.** A rolling, agent-run research process finds each candidate's position on
   each topic and writes it to the database that feeds the pages. It keeps running, so positions are added and
   updated over time.
4. **Every position has its source.** Each stored position carries the citation it came from.

## What it means for the races page

- The race card's "PAC support by issue" lines read from these positions. Until a candidate has one for an
  issue, the line shows the issue name and "Unavailable", muted and in italics.
- The project rules still hold: positions are stated with neutral stance words (supports, opposes), each with
  its evidence and an archived copy, and go through review before they show (docs/PLAN.md, Tag pipeline).

## Open, for later

- How suggestions are merged (by an agent, by an admin, or an agent with admin review).
- How often the research reruns for each candidate, and how it stays inside the monthly AI spend cap in
  docs/PLAN.md.

## One scheduled loop for every outside fetch

Jaiden's addition (voice call): "we should probably just kind of have a dedicated loop. Maybe it's like a daily
thing, or it's a weekly thing, and it runs all of those jobs that need to be fetched from other sources."

**What exists today.** One loop already does this for the data jobs: the `ingest` GitHub workflow
(`.github/workflows/ingest.yml`) runs nightly at 07:17 UTC, after the FEC's overnight bulk refresh, and can be
started by hand for chosen jobs. `ingest/run.ts` runs every job in `ingest/jobs/` in order, every night, then
checks each source's freshness and opens an issue when a job fails or a source is stale.

**Proposal.** Keep that one workflow as the loop, run it daily, and give each job a cadence: a job that isn't
due is skipped, judged from its last successful run (already recorded for the freshness check). New outside
fetches, election results and the issues research included, join as jobs in the same loop rather than as
separate schedules.

| Job | Source | Proposed cadence | Why |
|---|---|---|---|
| `fec-candidates`, `fec-committees`, `fec-summaries`, `fec-contributions` | FEC bulk files | Daily | The FEC refreshes the bulk files nightly |
| `fec-outside-spending` | FEC 24/48-hour reports, OpenFEC | Daily | New reports arrive every day, most of all before an election |
| `az-contributions` | See The Money (Arizona) | Daily | Refreshed nightly by the state |
| `congress-bills`, `congress-votes` | api.congress.gov, senate.gov | Daily | Votes and bill actions happen most days Congress sits |
| `lda` | lda.gov | Daily | Filings arrive continuously around the quarterly deadlines |
| `donor-resolution` | The donors loaded above | Daily, after contributions | New donor records each run |
| `legislators` | congress-legislators | Weekly | Changes rarely (new members, party switches) |
| `census-zcta-districts` | Census relationship files | Weekly | Changes once per Congress |
| Election results (new) | To be chosen (see the races notes) | Daily from Election Day until states certify, then weekly | Counts and calls move after election night |
| Issues research (new) | Agent research with cited sources | Daily, a capped batch per run | Works through "Unavailable" spots first; keeps within the monthly AI spend cap |

The issues research job needs an Anthropic API key as a repository secret (docs/PLAN.md, Operations), and its
coverage count (positions found out of candidate and topic pairs) goes in the run report beside the freshness
check, so a stalled loop shows up the same way a stale source does.
