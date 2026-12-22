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
