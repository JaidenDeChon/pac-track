-- Everything the officeholder record page (/officials/[slug]) and its PAC money
-- page show, in one read: public.official_record(slug, cycle).
--
-- Rules this function keeps (CLAUDE.md, docs/PLAN.md):
-- * Kinds of money stay apart. Each figure comes back as its own field with its
--   own data date and filing; nothing here adds direct money, conduit earmarks,
--   joint fundraising shares, outside spending or self-funding together, and
--   federal and state money come back as separate entries of `money`.
-- * Career figures add one kind of money across cycles only, keep the newest
--   data date and the filing of the newest cycle that has that kind.
-- * Individual donors are only those the ingest named ($1,000 or more to one
--   recipient in a cycle); everyone else is in the employer totals. Donor
--   records merged by donor matching are shown once, as their canonical record.
--
-- security invoker: readers see the same rows the tables' row-level security
-- gives them (public read). Called by the app through PostgREST as
-- /rest/v1/rpc/official_record.

create function public.official_record(p_slug text, p_cycle smallint default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_person public.people;
  v_redirect text;
  -- Rows to show per list. The lists are ranked by one kind of money at a time.
  v_top constant integer := 100;
  v_result jsonb;
begin
  select * into v_person from public.people where slug = p_slug;

  if v_person.id is null then
    -- FEC candidate IDs and Bioguide IDs redirect to the slug.
    select p.slug into v_redirect
    from public.person_ids i join public.people p on p.id = i.person_id
    where i.scheme in ('fec_candidate', 'bioguide') and i.value = upper(p_slug)
    limit 1;
    if v_redirect is not null then
      return jsonb_build_object('redirect', v_redirect);
    end if;
    return null;
  end if;

  with
  terms as (
    select jsonb_agg(jsonb_build_object(
      'jurisdiction', t.jurisdiction, 'chamber', t.chamber, 'state', t.state,
      'district', t.district, 'party', t.party, 'caucus', t.caucus,
      'start', t.start_date, 'end', t.end_date, 'website', t.website
    ) order by t.start_date desc) as list
    from public.terms t where t.person_id = v_person.id
  ),
  candidacies as (
    select jsonb_agg(jsonb_build_object(
      'year', r.year, 'jurisdiction', r.jurisdiction, 'state', r.state,
      'chamber', r.chamber, 'district', r.district, 'office_slug', r.office_slug,
      'election_type', r.election_type, 'election_date', r.election_date,
      'party', c.party, 'status', c.status, 'on_ballot', c.on_ballot,
      'withdrew_on', c.withdrew_on, 'result', c.result
    ) order by r.year desc, r.office_slug) as list
    from public.candidacies c join public.races r on r.id = c.race_id
    where c.person_id = v_person.id
  ),
  ids as (
    select jsonb_agg(jsonb_build_object('scheme', i.scheme, 'value', i.value) order by i.scheme, i.value) as list
    from public.person_ids i where i.person_id = v_person.id
  ),
  doubts as (
    select jsonb_agg(jsonb_build_object(
      'scheme', d.scheme, 'value', d.value, 'reason', d.reason, 'note', d.note,
      'status', d.status, 'as_of', d.as_of
    ) order by d.value, d.reason) as list
    from public.link_doubts d where d.person_id = v_person.id and d.status = 'open'
  ),
  committees as (
    select jsonb_agg(jsonb_build_object(
      'cycle', cc.cycle, 'designation', cc.designation, 'name', c.name, 'slug', c.slug,
      'fec_id', c.fec_id, 'jurisdiction', c.jurisdiction, 'state_filer_id', c.state_filer_id
    ) order by cc.cycle desc, cc.designation, c.name) as list
    from public.committee_candidates cc join public.committees c on c.id = cc.committee_id
    where cc.person_id = v_person.id and (p_cycle is null or cc.cycle = p_cycle)
  ),
  cycles as (
    select jsonb_agg(distinct t.cycle order by t.cycle desc) as list
    from public.recipient_cycle_totals t where t.person_id = v_person.id
  ),
  jurisdictions as (
    select distinct t.jurisdiction from public.recipient_cycle_totals t
    where t.person_id = v_person.id and (p_cycle is null or t.cycle = p_cycle)
  ),
  money as (
    select jsonb_agg(public.official_record_money(v_person.id, j.jurisdiction, p_cycle, v_top)
      order by j.jurisdiction = 'us' desc, j.jurisdiction) as list
    from jurisdictions j
  ),
  summaries as (
    select jsonb_agg(jsonb_build_object(
      'cycle', s.cycle, 'fec_candidate_id', s.fec_candidate_id, 'coverage_end_on', s.coverage_end_on,
      'receipts', s.receipts, 'individual_contributions', s.individual_contributions,
      'committee_contributions', s.committee_contributions, 'party_contributions', s.party_contributions,
      'candidate_contributions', s.candidate_contributions, 'candidate_loans', s.candidate_loans,
      'other_loans', s.other_loans, 'transfers_from_authorized', s.transfers_from_authorized,
      'individual_refunds', s.individual_refunds, 'committee_refunds', s.committee_refunds,
      'disbursements', s.disbursements, 'cash_start', s.cash_start, 'cash_end', s.cash_end,
      'debts', s.debts, 'as_of', s.as_of, 'source_file', s.source_file
    ) order by s.cycle desc, s.fec_candidate_id) as list
    from public.fec_candidate_summaries s
    where s.person_id = v_person.id and (p_cycle is null or s.cycle = p_cycle)
  )
  select jsonb_build_object(
    'person', jsonb_build_object(
      'slug', v_person.slug, 'full_name', v_person.full_name, 'first_name', v_person.first_name,
      'last_name', v_person.last_name, 'suffix', v_person.suffix, 'nickname', v_person.nickname,
      'photo_path', v_person.photo_path, 'photo_credit', v_person.photo_credit,
      'photo_source_url', v_person.photo_source_url
    ),
    'cycle', p_cycle,
    'cycles', coalesce((select list from cycles), '[]'),
    'terms', coalesce((select list from terms), '[]'),
    'candidacies', coalesce((select list from candidacies), '[]'),
    'ids', coalesce((select list from ids), '[]'),
    'doubts', coalesce((select list from doubts), '[]'),
    'committees', coalesce((select list from committees), '[]'),
    'summaries', coalesce((select list from summaries), '[]'),
    'money', coalesce((select list from money), '[]')
  ) into v_result;

  return v_result;
end
$$;

-- One jurisdiction's money for a person: the per-kind figures and the lists
-- behind them. p_cycle null = career (every cycle on file).
create function public.official_record_money(p_person uuid, p_jurisdiction text, p_cycle smallint, p_top integer)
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
      (array_agg(coordinated_filing_id order by cycle desc) filter (where coordinated_as_of is not null))[1] as coordinated_filing_id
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

comment on function public.official_record(text, smallint) is
  'Record page data for one person: profile, terms, races, IDs, open link doubts, and per-jurisdiction money (each kind its own figure with its data date and filing). Null cycle = career. An FEC or Bioguide ID returns {redirect: slug}.';

revoke all on function public.official_record(text, smallint) from public;
revoke all on function public.official_record_money(uuid, text, smallint, integer) from public;
grant execute on function public.official_record(text, smallint) to anon, authenticated, service_role;
grant execute on function public.official_record_money(uuid, text, smallint, integer) to anon, authenticated, service_role;
