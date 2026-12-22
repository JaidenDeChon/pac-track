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

## Readers' own API key (optional)

Jaiden's addition (voice call): "Let's make it an option for users of the Pac Tracker app to plug in their own
API key in order to have their LLM service of choice perform the research on their chosen topics if they don't
want to wait."

**What it does.** An optional setting where a reader adds an API key for an LLM provider they choose. The app
then runs the research for that reader's chosen topics right away, with their key, instead of waiting for the
scheduled loop. Readers without a key see the same results once the loop reaches those topics.

**Keeping the key safe.** A reader's key is a secret, so:

- It is sent once, over HTTPS, to the server and never stored in the browser (not in local storage or cookies).
- It is stored encrypted at rest, with the encryption key held outside the database (for example in the
  hosting provider's secret store), and only the server can decrypt it when it starts a run.
- It is never logged, never put in error reports or the run report, and never returned to the browser. The
  settings page shows only that a key is on file, the provider, and its last four characters.
- The reader can replace or delete it at any time; deleting removes it at once, not at the next cleanup.
- It is used only for that reader's own research runs, with a per-run and per-day request cap the reader sets,
  so a bug can't spend their money without limit.
- Reading still needs no sign-in, so a stored key is tied to the reader's browser ID (see "Where a reader's
  settings live" below) until reader sign-in exists.

**How the reader's agent posts results: an MCP server.** Jaiden: "the agent that they plug in will need to have
some kind of control um, over the API so that they can post results... So let's just make sure that it's built in a
secure way. And an AI native way. Whether that be a REST API or MCP."

Picked: a remote MCP server (`/mcp` on the app, over HTTPS), with the same handlers callable as plain JSON over
HTTP for agents that can't speak MCP. Why MCP first:

- It is the interface agents already plug into: a reader adds pac-track as a connector in the assistant they use,
  and the agent sees typed tools with descriptions, so no custom glue or prompt is needed.
- The agent can do the whole job through it: ask what needs research, read the sources the app already has, and
  post positions back, instead of the app driving the agent.
- The reader's LLM key then stays with their own agent. The app never needs to store it, which removes the riskiest
  part of the stored-key option above; the stored-key option stays only for readers who want the app to run the
  research for them.

Tools (all scoped to the signed-in reader):

- `list_my_topics`: the reader's chosen topics.
- `list_research_gaps`: candidate and topic pairs that show "Unavailable" for those topics, with what the app
  already knows (bills, votes, sources on file).
- `submit_position`: one candidate, one topic, a stance (supports or opposes, the project's stance words), a short
  summary, and the source URL with a quote from it. Required fields; anything else is refused.
- `list_my_results` and `delete_my_result`: see and remove their own personal results.

Security:

- Auth by OAuth (the MCP authorization flow) or, for simple agents, a personal access token the reader creates in
  settings. Tokens are per reader, shown once, stored only as a hash, expire, can be revoked at any time, and carry
  one scope: write and read that reader's own personal results. No token can touch the shared system results or
  another reader's results.
- Every submission is validated on the server: known candidate and topic, allowed stance word, length limits,
  source URL over HTTPS. The app fetches the source, archives a copy and checks that the quoted text is there before
  the result shows, even to that reader.
- Rate limits per token, and every call logged by token ID and time (never the token itself), so a misused token
  can be traced and revoked.
- Text from the agent is stored as data and shown as plain text, never as markup.

**Personal results, kept apart.** Jaiden's follow-up: "if that's going to be the case where a user has their own
results in there, um, there needs to be an easy to find place in the UI where they can switch back to the system
results for that topic instead of their personal results." So:

- Results from a reader's own key are personal to that reader. They are stored apart from the shared system
  results and shown only to that reader; they never change what anyone else sees.
- Every topic the reader has researched with their own key has a clear, easy-to-find switch with three choices,
  on the card or page where that topic shows: "My results", "System results" and "Both". Their choice is
  remembered per topic.
- "Both" (Jaiden: "Let's make it also an option to combine the results and show them on the same UI") shows the
  reader's results and the system's results together in one view. Each result is marked as theirs or the
  system's and shows its own source; where the two disagree on a candidate's stance, both are shown, never
  merged into one answer.
- Personal results are labeled as theirs wherever they show, with the provider and model that produced them and
  the date of the run, so they're never mistaken for the system's reviewed results.
- Each personal position still carries its source URL, and the app re-reads the cited source to confirm the
  claim before showing it, so a different model or prompt on the reader's side can't show an unsupported
  position, even to them.

## Where a reader's settings live (no reader accounts yet)

Jaiden (voice call): "They can stay in the browser's local storage for now with the plan that in the future, when we
add the ability for a user to sign in so that they can take their experience on the go between devices, that the
local storage and stuff that's powering the app that is currently loaded on the user's browser is ported into the
real app's storage."

**Now: the browser.** Everything that is only about how one reader sees the app stays in local storage, as the
existing `/settings` choices already do: chosen issues, their own display names for topics, the My results /
System results / Both choice per topic, sort and filter defaults.

**Built to move later.** All of it sits under one versioned key with a plain shape (a schema version, then one
section per feature), read and written only through `useSettings` and its helpers, never ad hoc from components.
When reader sign-in arrives, the first sign-in uploads that object to the reader's account, the server merges it
(account wins on conflicts, with the reader asked when the two differ), and from then on the account is the source
and local storage is a cache.

**What can't live only in the browser.** A reader's own agent posts results from outside their browser, so personal
results and their access tokens need a server-side owner even before sign-in. Proposal:

- The browser creates a random reader ID the first time a reader turns on personal research, and keeps it in the
  same local storage object. It carries no name, email or other detail.
- Access tokens and personal results are stored server-side under that ID. The settings page lists the reader's
  tokens and results and can revoke or delete them.
- Tokens expire, so a reader who clears their browser data doesn't leave a working token behind. Personal results
  tied to an ID no browser has used for a set time are deleted.
- The settings page offers a one-time recovery code (and a download of the settings object) so a reader can move
  to a new browser before sign-in exists.
- When sign-in arrives, the browser's reader ID and everything under it move to the account with the rest of the
  settings, the same way.

## Open, for later

- Whether a reader can offer their personal results to the shared review queue, where they would go through the
  same review as the loop's own research before anyone else sees them.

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
