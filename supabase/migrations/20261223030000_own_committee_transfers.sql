-- Money from a candidate's own campaign committees (rule 12 in
-- ingest/jobs/fec-contributions.ts): a pas2 contribution whose giving committee
-- is a House, Senate or presidential campaign committee of the same person (a
-- House committee giving to the same candidate's Senate campaign, an old
-- campaign giving to the new one). It moves money inside one person's
-- campaigns, so it is its own figure, never added to direct_pac or
-- direct_party, and the giving committee is not listed as a donor. On the 2026
-- load, 63 candidates had such transfers counted as PAC money (about $3.9M).

alter table public.recipient_cycle_totals
  add column own_committee_transfers public.usd not null default 0,
  add column own_committee_transfers_count integer not null default 0,
  add column own_transfers_as_of date,
  add column own_transfers_filing_id text;

comment on column public.recipient_cycle_totals.own_committee_transfers is
  'Contributions from the candidate''s own other campaign committees (pas2 24K, 24Z, 24P from a principal or authorized House, Senate or presidential committee of the same person). Not PAC money; never added to direct_pac, direct_party or any other figure.';

-- The record page's money read, with the new figure in totals. Unchanged otherwise.
create or replace function public.official_record_money(p_person uuid, p_jurisdiction text, p_cycle smallint, p_top integer)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with
  totals as (
    select
      sum(direct_individual) as direct_individual, sum(direct_individual_count) as direct_individual_count,
      sum(direct_pac) as direct_pac, sum(direct_pac_count) as direct_pac_count,
      sum(direct_party) as direct_party, sum(direct_party_count) as direct_party_count,
      max(direct_as_of) as direct_as_of,
      (array_agg(direct_filing_id order by cycle desc) filter (where direct_as_of is not null))[1] as direct_filing_id,
      sum(earmarked) as earmarked, sum(earmarked_count) as earmarked_count,
      max(earmarked_as_of) as earmarked_as_of,
      (array_agg(earmarked_filing_id order by cycle desc) filter (where earmarked_as_of is not null))[1] as earmarked_filing_id,
      sum(outside_support) as outside_support, sum(outside_support_count) as outside_support_count,
      sum(outside_oppose) as outside_oppose, sum(outside_oppose_count) as outside_oppose_count,
      max(outside_as_of) as outside_as_of,
      (array_agg(outside_filing_id order by cycle desc) filter (where outside_as_of is not null))[1] as outside_filing_id,
      sum(candidate_contributions) as candidate_contributions, sum(candidate_contributions_count) as candidate_contributions_count,
      sum(candidate_loans) as candidate_loans, sum(candidate_loans_count) as candidate_loans_count,
      sum(candidate_loan_repayments) as candidate_loan_repayments, sum(candidate_loan_repayments_count) as candidate_loan_repayments_count,
      max(self_as_of) as self_as_of,
      (array_agg(self_filing_id order by cycle desc) filter (where self_as_of is not null))[1] as self_filing_id,
      sum(jfc_transfers) as jfc_transfers, sum(jfc_transfers_count) as jfc_transfers_count,
      max(jfc_as_of) as jfc_as_of,
      (array_agg(jfc_filing_id order by cycle desc) filter (where jfc_as_of is not null))[1] as jfc_filing_id,
      sum(coordinated_party) as coordinated_party, sum(coordinated_party_count) as coordinated_party_count,
      max(coordinated_as_of) as coordinated_as_of,
      (array_agg(coordinated_filing_id order by cycle desc) filter (where coordinated_as_of is not null))[1] as coordinated_filing_id,
      sum(own_committee_transfers) as own_committee_transfers, sum(own_committee_transfers_count) as own_committee_transfers_count,
      max(own_transfers_as_of) as own_transfers_as_of,
      (array_agg(own_transfers_filing_id order by cycle desc) filter (where own_transfers_as_of is not null))[1] as own_transfers_filing_id
    from public.recipient_cycle_totals
    where person_id = p_person and jurisdiction = p_jurisdiction and (p_cycle is null or cycle = p_cycle)
  ),
  -- Donor totals for the period, one row per donor, with merged donor records
  -- combined under their canonical record (recipient_donor_entity_totals).
  donor_rows as (
    select t.donor_id,
      sum(t.direct) as direct, sum(t.direct_count) as direct_count,
      sum(t.earmarked) as earmarked, sum(t.earmarked_count) as earmarked_count,
      sum(t.jfc) as jfc, sum(t.jfc_count) as jfc_count,
      min(t.first_on) as first_on, max(t.last_on) as last_on, max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_donor_entity_totals t
    where t.person_id = p_person and t.jurisdiction = p_jurisdiction and (p_cycle is null or t.cycle = p_cycle)
    group by t.donor_id
  ),
  committee_donors as (
    select r.*, c.slug, c.name, c.fec_id, c.committee_type, c.designation, c.org_type,
      c.connected_org, c.state, c.filer_type,
      (c.committee_type in ('X', 'Y', 'Z') or c.filer_type = 'party') as is_party
    from donor_rows r
    join public.donors d on d.id = r.donor_id and d.kind = 'committee'
    join public.committees c on c.id = d.committee_id
    where r.direct <> 0 or r.jfc <> 0 or r.earmarked <> 0
  ),
  individual_donors as (
    select r.*, d.slug, d.name, d.employer, d.occupation, d.city, d.state
    from donor_rows r
    join public.donors d on d.id = r.donor_id and d.kind = 'individual'
  ),
  individuals_ranked as (
    select i.*,
      row_number() over (order by i.direct desc, i.name) as rank_direct,
      row_number() over (order by i.earmarked desc, i.name) as rank_earmarked
    from individual_donors i
  ),
  employer_rows as (
    select t.employer,
      sum(t.direct) as direct, sum(t.direct_count) as direct_count,
      sum(t.earmarked) as earmarked, sum(t.earmarked_count) as earmarked_count,
      max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_employer_totals t
    where t.person_id = p_person and t.jurisdiction = p_jurisdiction and (p_cycle is null or t.cycle = p_cycle)
    group by t.employer
  ),
  employers_ranked as (
    select e.*,
      row_number() over (order by e.direct desc, e.employer) as rank_direct,
      row_number() over (order by e.earmarked desc, e.employer) as rank_earmarked
    from employer_rows e
  ),
  state_rows as (
    select t.state,
      sum(t.direct) as direct, sum(t.direct_count) as direct_count,
      sum(t.earmarked) as earmarked, sum(t.earmarked_count) as earmarked_count,
      max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_state_totals t
    where t.person_id = p_person and t.jurisdiction = p_jurisdiction and (p_cycle is null or t.cycle = p_cycle)
    group by t.state
  ),
  spender_rows as (
    select t.committee_id,
      sum(t.supports) as supports, sum(t.supports_count) as supports_count,
      sum(t.opposes) as opposes, sum(t.opposes_count) as opposes_count,
      max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_spender_totals t
    where t.person_id = p_person and t.jurisdiction = p_jurisdiction and (p_cycle is null or t.cycle = p_cycle)
    group by t.committee_id
  ),
  spenders_ranked as (
    select s.*, c.slug, c.name, c.fec_id, c.committee_type, c.state,
      row_number() over (order by s.supports desc, c.name) as rank_supports,
      row_number() over (order by s.opposes desc, c.name) as rank_opposes
    from spender_rows s join public.committees c on c.id = s.committee_id
  )
  select jsonb_build_object(
    'jurisdiction', p_jurisdiction,
    'totals', (select to_jsonb(totals) from totals),
    'pacs', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', name, 'fec_id', fec_id, 'committee_type', committee_type,
        'designation', designation, 'org_type', org_type, 'connected_org', connected_org,
        'state', state, 'is_party', coalesce(is_party, false),
        'direct', direct, 'direct_count', direct_count, 'jfc', jfc, 'jfc_count', jfc_count,
        'earmarked', earmarked, 'earmarked_count', earmarked_count,
        'first_on', first_on, 'last_on', last_on, 'as_of', as_of, 'filing_id', filing_id
      ) order by direct desc, name) from committee_donors), '[]'),
    'individuals', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', name, 'employer', employer, 'occupation', occupation,
        'city', city, 'state', state,
        'direct', direct, 'direct_count', direct_count, 'earmarked', earmarked, 'earmarked_count', earmarked_count,
        'first_on', first_on, 'last_on', last_on, 'as_of', as_of, 'filing_id', filing_id
      ) order by direct desc, name) from individuals_ranked
      where (rank_direct <= p_top and direct > 0) or (rank_earmarked <= p_top and earmarked > 0)), '[]'),
    'individual_stats', (select jsonb_build_object(
        'count', count(*),
        'direct', coalesce(sum(direct), 0), 'direct_donors', count(*) filter (where direct > 0),
        'earmarked', coalesce(sum(earmarked), 0), 'earmarked_donors', count(*) filter (where earmarked > 0)
      ) from individual_donors),
    'employers', coalesce((select jsonb_agg(jsonb_build_object(
        'employer', employer, 'direct', direct, 'direct_count', direct_count,
        'earmarked', earmarked, 'earmarked_count', earmarked_count, 'as_of', as_of, 'filing_id', filing_id
      ) order by direct desc, employer) from employers_ranked
      where (rank_direct <= p_top and direct > 0) or (rank_earmarked <= p_top and earmarked > 0)), '[]'),
    'employer_stats', (select jsonb_build_object(
        'count', count(*), 'direct', coalesce(sum(direct), 0), 'earmarked', coalesce(sum(earmarked), 0),
        'as_of', max(as_of)
      ) from employer_rows),
    'states', coalesce((select jsonb_agg(jsonb_build_object(
        'state', state, 'direct', direct, 'direct_count', direct_count,
        'earmarked', earmarked, 'earmarked_count', earmarked_count, 'as_of', as_of, 'filing_id', filing_id
      ) order by state) from state_rows), '[]'),
    'spenders', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', name, 'fec_id', fec_id, 'committee_type', committee_type, 'state', state,
        'supports', supports, 'supports_count', supports_count, 'opposes', opposes, 'opposes_count', opposes_count,
        'as_of', as_of, 'filing_id', filing_id
      ) order by supports desc, opposes desc, name) from spenders_ranked
      where (rank_supports <= p_top and supports > 0) or (rank_opposes <= p_top and opposes > 0)), '[]'),
    'spender_stats', (select jsonb_build_object(
        'supporting', count(*) filter (where supports > 0), 'opposing', count(*) filter (where opposes > 0)
      ) from spender_rows)
  )
$$;

revoke all on function public.official_record_money(uuid, text, smallint, integer) from public;
grant execute on function public.official_record_money(uuid, text, smallint, integer) to anon, authenticated, service_role;
