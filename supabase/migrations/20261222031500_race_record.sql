-- Everything the race page (/races/[state]/[office]/[year]) shows, in one read:
-- public.race_record(state, office_slug, year).
--
-- A race is one seat in one election year. The page puts its candidates side by
-- side; the per-candidate detail lower on the page (PAC donut, map, named donors)
-- comes from public.official_record, one candidate at a time.
--
-- Rules this function keeps (CLAUDE.md, docs/PLAN.md):
-- * Kinds of money stay apart. Each candidate's figures come back as the stored
--   per-kind fields of recipient_cycle_totals, each with its own data date and
--   filing; nothing here adds kinds together, or candidates together.
-- * Federal and state money stay apart: a race belongs to one jurisdiction and
--   reads only that jurisdiction's money.
-- * Only committees are named in the race-wide lists (outside spenders, and PACs
--   that gave to more than one candidate). Individual donors are not listed here.
--
-- security invoker: readers see the rows the tables' row-level security gives
-- them (public read). Called by the app through PostgREST as /rest/v1/rpc/race_record.

-- General-election results (ingest job election-results): civicAPI's vote counts
-- and winner calls, one row per race, candidate and source. confirmed is true
-- only when the call agrees with the state's own results (see the job); the race
-- page shows Won or Lost only for confirmed rows. All rows are unofficial until
-- the states certify.
create table public.race_results (
  race_id uuid not null references public.races (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  source text not null check (source in ('civicapi')),
  -- The source's own race ID, e.g. civicAPI's /api/v2/race/{id}.
  source_race_id text not null,
  votes bigint check (votes >= 0),
  pct numeric(7, 4),
  percent_reporting numeric(7, 4),
  winner boolean not null default false,
  confirmed boolean not null default false,
  -- The state results file that confirmed the call, and its date.
  confirm_source_url text,
  confirm_as_of date,
  -- The source's last update for the race.
  as_of date not null,
  fetched_at timestamptz not null default now(),
  unofficial boolean not null default true,
  primary key (race_id, person_id, source),
  check (not confirmed or confirm_source_url is not null)
);
create index race_results_person_idx on public.race_results (person_id);

alter table public.race_results enable row level security;
revoke all on public.race_results from anon, authenticated;
grant select on public.race_results to anon, authenticated;
create policy "public read" on public.race_results for select to anon, authenticated using (true);

comment on table public.race_results is
  'Unofficial general-election results by race and candidate (ingest job election-results). Won or Lost is shown only where confirmed.';

create function public.race_record(p_state text, p_office text, p_year smallint)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_race public.races;
  -- The race's candidates. Filters use = any(v_people) so the planner can push them
  -- into the grouped donor view (recipient_donor_entity_totals) instead of grouping it all.
  v_people uuid[];
  -- Committees listed per race-wide list.
  v_top constant integer := 200;
  v_today date := current_date;
  v_result jsonb;
begin
  -- A federal race and a state race never share a slug in practice; federal wins if they do.
  select * into v_race from public.races
  where state = lower(p_state) and office_slug = lower(p_office) and year = p_year
  order by jurisdiction = 'us' desc, jurisdiction
  limit 1;

  if v_race.id is null then
    return null;
  end if;

  select coalesce(array_agg(person_id), '{}') into v_people from public.candidacies where race_id = v_race.id;

  with
  cands as (
    select c.*, p.slug, p.full_name, p.first_name, p.last_name, p.suffix, p.photo_path
    from public.candidacies c join public.people p on p.id = c.person_id
    where c.race_id = v_race.id
  ),
  -- Whether the candidate holds this seat today (House: same district; Senate: same state).
  seat_terms as (
    select t.person_id, t.party, t.start_date, t.end_date
    from public.terms t
    where t.jurisdiction = v_race.jurisdiction and t.chamber = v_race.chamber and t.state = v_race.state
      and (v_race.chamber = 'upper' or coalesce(t.district, '') = coalesce(v_race.district, ''))
      and t.start_date <= v_today and (t.end_date is null or t.end_date > v_today)
  ),
  in_state as (
    select s.person_id,
      sum(s.direct) filter (where s.state = v_race.state) as direct,
      sum(s.direct_count) filter (where s.state = v_race.state) as direct_count,
      sum(s.earmarked) filter (where s.state = v_race.state) as earmarked,
      sum(s.earmarked_count) filter (where s.state = v_race.state) as earmarked_count,
      sum(s.direct) as all_direct, sum(s.earmarked) as all_earmarked,
      sum(s.direct) filter (where s.state = '') as unknown_direct,
      sum(s.earmarked) filter (where s.state = '') as unknown_earmarked,
      max(s.as_of) as as_of,
      (array_agg(s.source_filing_id order by s.as_of desc))[1] as filing_id
    from public.recipient_state_totals s
    where s.person_id = any(v_people)
      and s.cycle = v_race.year and s.jurisdiction = v_race.jurisdiction
    group by s.person_id
  ),
  candidates as (
    select jsonb_agg(jsonb_build_object(
      'slug', c.slug, 'full_name', c.full_name, 'first_name', c.first_name, 'last_name', c.last_name,
      'suffix', c.suffix, 'photo_path', c.photo_path,
      'party', c.party, 'status', c.status, 'on_ballot', c.on_ballot,
      'withdrew_on', c.withdrew_on, 'result', c.result,
      'holds_seat', exists (select 1 from seat_terms st where st.person_id = c.person_id),
      -- Unofficial result. result is won or lost only for a confirmed call.
      'call', (
        select jsonb_build_object(
          'source', rr.source, 'source_race_id', rr.source_race_id,
          'votes', rr.votes, 'pct', rr.pct, 'percent_reporting', rr.percent_reporting,
          'winner', rr.winner, 'confirmed', rr.confirmed,
          'result', case when rr.confirmed then case when rr.winner then 'won' else 'lost' end end,
          'confirm_source_url', rr.confirm_source_url, 'confirm_as_of', rr.confirm_as_of,
          'as_of', rr.as_of, 'unofficial', rr.unofficial
        )
        from public.race_results rr
        where rr.race_id = v_race.id and rr.person_id = c.person_id
        order by rr.confirmed desc, rr.as_of desc
        limit 1
      ),
      'totals', (
        select to_jsonb(t) - 'person_id' - 'cycle' - 'jurisdiction'
        from public.recipient_cycle_totals t
        where t.person_id = c.person_id and t.cycle = v_race.year and t.jurisdiction = v_race.jurisdiction
      ),
      'summaries', coalesce((
        select jsonb_agg(jsonb_build_object(
          'cycle', s.cycle, 'fec_candidate_id', s.fec_candidate_id, 'coverage_end_on', s.coverage_end_on,
          'receipts', s.receipts, 'individual_contributions', s.individual_contributions,
          'committee_contributions', s.committee_contributions, 'party_contributions', s.party_contributions,
          'candidate_contributions', s.candidate_contributions, 'candidate_loans', s.candidate_loans,
          'other_loans', s.other_loans, 'transfers_from_authorized', s.transfers_from_authorized,
          'individual_refunds', s.individual_refunds, 'committee_refunds', s.committee_refunds,
          'disbursements', s.disbursements, 'cash_start', s.cash_start, 'cash_end', s.cash_end,
          'debts', s.debts, 'as_of', s.as_of, 'source_file', s.source_file
        ) order by s.fec_candidate_id)
        from public.fec_candidate_summaries s
        -- Campaign report totals are federal (FEC); a state race has none.
        where v_race.jurisdiction = 'us' and s.person_id = c.person_id and s.cycle = v_race.year
      ), '[]'),
      'in_state', (
        select jsonb_build_object(
          'direct', coalesce(i.direct, 0), 'direct_count', coalesce(i.direct_count, 0),
          'earmarked', coalesce(i.earmarked, 0), 'earmarked_count', coalesce(i.earmarked_count, 0),
          'all_direct', coalesce(i.all_direct, 0), 'all_earmarked', coalesce(i.all_earmarked, 0),
          'unknown_direct', coalesce(i.unknown_direct, 0), 'unknown_earmarked', coalesce(i.unknown_earmarked, 0),
          'as_of', i.as_of, 'filing_id', i.filing_id
        ) from in_state i where i.person_id = c.person_id
      )
    ) order by c.last_name, c.first_name, c.slug) as list
    from cands c
  ),
  -- Who holds the seat today, whether or not they are running.
  holders as (
    select jsonb_agg(jsonb_build_object(
      'slug', p.slug, 'full_name', p.full_name, 'party', st.party,
      'since', st.start_date, 'term_ends', st.end_date
    ) order by p.last_name) as list
    from seat_terms st join public.people p on p.id = st.person_id
    where v_race.chamber = 'lower'
  ),
  years as (
    select jsonb_agg(r.year order by r.year desc) as list
    from public.races r
    where r.jurisdiction = v_race.jurisdiction and r.state = v_race.state and r.office_slug = v_race.office_slug
  ),
  -- Outside spending in the race: one entry per spender, with what it spent for and
  -- against each candidate. Support and opposition stay separate amounts.
  spend_rows as (
    select s.committee_id, c.slug as person_slug,
      s.supports, s.supports_count, s.opposes, s.opposes_count, s.as_of, s.source_filing_id
    from public.recipient_spender_totals s join cands c on c.person_id = s.person_id
    where s.person_id = any(v_people) and s.cycle = v_race.year and s.jurisdiction = v_race.jurisdiction
      and (s.supports <> 0 or s.opposes <> 0)
  ),
  spenders as (
    select jsonb_agg(x.obj order by x.top desc, x.name) as list
    from (
      select cm.name, greatest(max(r.supports), max(r.opposes)) as top,
        jsonb_build_object(
          'slug', cm.slug, 'name', cm.name, 'fec_id', cm.fec_id, 'committee_type', cm.committee_type,
          'rows', jsonb_agg(jsonb_build_object(
            'slug', r.person_slug, 'supports', r.supports, 'supports_count', r.supports_count,
            'opposes', r.opposes, 'opposes_count', r.opposes_count,
            'as_of', r.as_of, 'filing_id', r.source_filing_id
          ) order by r.person_slug)
        ) as obj
      from spend_rows r join public.committees cm on cm.id = r.committee_id
      group by cm.id, cm.name, cm.slug, cm.fec_id, cm.committee_type
      order by greatest(max(r.supports), max(r.opposes)) desc, cm.name
      limit v_top
    ) x
  ),
  -- PACs and party committees that gave direct contributions to more than one
  -- candidate in the race. Direct money only; JFC shares and earmarks are not direct.
  gift_rows as (
    select d.committee_id, c.slug as person_slug, t.direct, t.direct_count, t.as_of, t.source_filing_id
    from public.recipient_donor_entity_totals t
    join cands c on c.person_id = t.person_id
    join public.donors d on d.id = t.donor_id and d.kind = 'committee'
    where t.person_id = any(v_people) and t.cycle = v_race.year and t.jurisdiction = v_race.jurisdiction and t.direct > 0
  ),
  shared as (
    select jsonb_agg(x.obj order by x.total_rank desc, x.name) as list
    from (
      select cm.name, max(g.direct) as total_rank,
        jsonb_build_object(
          'slug', cm.slug, 'name', cm.name, 'fec_id', cm.fec_id, 'committee_type', cm.committee_type,
          'is_party', coalesce(cm.committee_type in ('X', 'Y', 'Z') or cm.filer_type = 'party', false),
          'rows', jsonb_agg(jsonb_build_object(
            'slug', g.person_slug, 'direct', g.direct, 'direct_count', g.direct_count,
            'as_of', g.as_of, 'filing_id', g.source_filing_id
          ) order by g.person_slug)
        ) as obj
      from gift_rows g join public.committees cm on cm.id = g.committee_id
      group by cm.id, cm.name, cm.slug, cm.fec_id, cm.committee_type, cm.filer_type
      having count(distinct g.person_slug) > 1
      order by max(g.direct) desc, cm.name
      limit v_top
    ) x
  )
  select jsonb_build_object(
    'race', jsonb_build_object(
      'jurisdiction', v_race.jurisdiction, 'state', v_race.state, 'chamber', v_race.chamber,
      'district', v_race.district, 'year', v_race.year, 'election_type', v_race.election_type,
      'election_date', v_race.election_date, 'office_slug', v_race.office_slug
    ),
    'years', coalesce((select list from years), '[]'),
    'holders', coalesce((select list from holders), '[]'),
    'candidates', coalesce((select list from candidates), '[]'),
    'spenders', coalesce((select list from spenders), '[]'),
    'shared_pacs', coalesce((select list from shared), '[]')
  ) into v_result;

  return v_result;
end
$$;

comment on function public.race_record(text, text, smallint) is
  'Race page data for one seat and year: the race, who holds the seat, each candidate with per-kind money (each its own figure with its data date and filing), outside spenders by candidate, and committees that gave to more than one candidate.';

-- Races index: the seats up in one year, with candidate counts. p_state null = every state.
create function public.race_list(p_year smallint, p_state text default null)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'jurisdiction', r.jurisdiction, 'state', r.state, 'chamber', r.chamber, 'district', r.district,
    'year', r.year, 'election_type', r.election_type, 'office_slug', r.office_slug,
    'candidates', (select count(*) from public.candidacies c where c.race_id = r.id),
    'incumbents', (
      select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'full_name', p.full_name, 'party', c.party) order by p.last_name), '[]')
      from public.candidacies c join public.people p on p.id = c.person_id
      where c.race_id = r.id and c.status = 'incumbent'
    )
  ) order by r.state, r.chamber desc, r.office_slug), '[]')
  from public.races r
  where r.year = p_year and (p_state is null or r.state = lower(p_state))
$$;

comment on function public.race_list(smallint, text) is
  'Races index: every race in a year (optionally one state), with its candidate count and incumbents.';

revoke all on function public.race_record(text, text, smallint) from public;
revoke all on function public.race_list(smallint, text) from public;
grant execute on function public.race_record(text, text, smallint) to anon, authenticated, service_role;
grant execute on function public.race_list(smallint, text) to anon, authenticated, service_role;
