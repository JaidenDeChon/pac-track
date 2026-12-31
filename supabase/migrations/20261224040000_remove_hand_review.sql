-- Takes out everything that needed a person to sign in and decide (docs/PLAN.md, Decisions).
--
-- pac-track shows what public filings say; no one edits or approves it by hand. This drops the admin
-- accounts and their access, the queues they worked through (suggestions, bad-merge reports, proposed
-- donor matches) and the tables that only held items waiting for approval (bill summaries, officials'
-- quotes, review history). What stays runs by itself:
--
-- * donor_matches holds only pairs the matching rules merged.
-- * link_doubts keeps its notes until the data no longer supports them.
-- * tags are public once an automatic check has confirmed them against an archived source.
--
-- It also closes the older tables Supabase opened by default: new tables and views in public are granted
-- to anon and authenticated in full, and migrations after the initial schema added their grants on top.

-- Nothing people sent or wrote is dropped unseen.
do $$
declare
  t text;
  used boolean;
begin
  foreach t in array array[
    'admins', 'suggestions', 'donor_match_reports', 'bill_summaries', 'stated_reasons', 'review_events'
  ] loop
    execute format('select exists (select 1 from public.%I)', t) into used;
    if used then
      raise exception 'public.% has rows. Save or delete them before this migration drops the table.', t;
    end if;
  end loop;
end
$$;

-- Admin access ---------------------------------------------------------------------

-- Every "admin ..." policy, and the public ones that let admins see more. The latter are made again below.
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname from pg_policies
    where schemaname = 'public' and concat(qual, with_check) like '%is_admin()%'
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end
$$;

-- Suggestions ----------------------------------------------------------------------

drop function public.submit_suggestion(jsonb, inet);
drop function public.tidy_suggestions();
drop table public.suggestion_senders, public.suggestion_window, public.suggestion_settings, public.suggestions;

-- Bill summaries, quotes and review history ----------------------------------------

drop table public.review_events, public.bill_summary_sources, public.bill_summaries, public.stated_reasons;
drop function public.check_stated_reason_source();
comment on table public.bill_documents is
  'CRS summaries and CBO cost estimates from api.congress.gov, shown as published.';

-- Tags -----------------------------------------------------------------------------

drop index public.tags_issue_idx, public.tags_recheck_idx;
alter table public.tags
  drop column review_status,
  add constraint tags_confirmed_has_copy check (verification_status <> 'confirmed' or evidence_snapshot_id is not null);
drop domain public.review_status;
create index tags_issue_idx on public.tags (issue_slug) where verification_status = 'confirmed';
create index tags_recheck_idx on public.tags (last_verified_at nulls first) where verification_status = 'confirmed';
create policy "public read confirmed" on public.tags for select to anon, authenticated
  using (verification_status = 'confirmed');

-- Donor matches --------------------------------------------------------------------

drop view public.donor_match_review;
drop table public.donor_match_reports;
drop function public.donor_match_reports_before(), public.donor_match_reports_after();

drop trigger donor_matches_before on public.donor_matches;
drop trigger donor_matches_after on public.donor_matches;
drop function public.donor_matches_before(), public.donor_matches_after();
drop table public.donor_match_events;

delete from public.donor_matches where status not in ('active', 'reverted');
drop index public.donor_matches_proposed_idx;
alter table public.donor_matches
  drop column decided_by,
  drop column decided_at,
  drop column note,
  drop constraint donor_matches_method_check,
  drop constraint donor_matches_status_check,
  add constraint donor_matches_method_check check (method = 'rule'),
  add constraint donor_matches_status_check check (status in ('active', 'reverted'));
comment on table public.donor_matches is
  'Pairs of donor records the matching rules merged, with a confidence score. active: merged on pages through donor_canonical. reverted: was merged, until the rules no longer supported it.';
comment on column public.donor_matches.confidence is
  'Score from the matching rules (ingest/lib/donor-match.ts), 0 to 1.';
comment on column public.donor_matches.evidence is
  'What the score is made of. Not public: it can name alias spellings.';
create policy "public read active" on public.donor_matches for select to anon, authenticated
  using (status = 'active');

create trigger donor_matches_touch before update on public.donor_matches
  for each row execute function public.touch_updated_at();

-- Removing a donor removes its matches, and the map follows. The matching job sets
-- pac.bulk_donor_matches and rebuilds the map once at the end.
create function public.donor_matches_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('pac.bulk_donor_matches', true), '') <> 'on'
    and ((tg_op <> 'INSERT' and old.status = 'active') or (tg_op <> 'DELETE' and new.status = 'active')) then
    perform public.refresh_donor_canonical(case
      when tg_op = 'DELETE' then array[old.donor_a, old.donor_b]
      when tg_op = 'INSERT' then array[new.donor_a, new.donor_b]
      else array[old.donor_a, old.donor_b, new.donor_a, new.donor_b] end);
  end if;
  return null;
end
$$;
create trigger donor_matches_after after insert or update or delete on public.donor_matches
  for each row execute function public.donor_matches_after();

-- Records in doubt -----------------------------------------------------------------

alter table public.link_doubts
  drop column status,
  drop column reviewed_by,
  drop column reviewed_on;
comment on table public.link_doubts is
  'Doubts about an ID-to-person link, shown on the person''s page for as long as the data supports them.';

-- The record page's read, without the doubts' status. Unchanged otherwise.
create or replace function public.official_record(p_slug text, p_cycle smallint default null)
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
      'scheme', d.scheme, 'value', d.value, 'reason', d.reason, 'note', d.note, 'as_of', d.as_of
    ) order by d.value, d.reason) as list
    from public.link_doubts d where d.person_id = v_person.id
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

-- Admins ---------------------------------------------------------------------------

drop function public.is_admin();
drop table public.admins;

-- Access ---------------------------------------------------------------------------

-- No one signs in, so authenticated gets what anon gets: reading published data.
revoke all on all tables in schema public from authenticated;
revoke all on all sequences in schema public from authenticated;
revoke all on
  public.link_doubts, public.donor_matches, public.donor_canonical, public.zcta_districts,
  public.district_plan_changes, public.donor_entities, public.recipient_donor_entity_totals,
  public.ingest_freshness
from anon;

grant select on
  public.link_doubts, public.donor_canonical, public.zcta_districts, public.district_plan_changes,
  public.donor_entities, public.recipient_donor_entity_totals, public.ingest_freshness
to anon;
grant select (id, donor_a, donor_b, confidence, method, status, created_at, updated_at)
  on public.donor_matches to anon;
grant select (source, status, finished_at, data_as_of) on public.ingest_runs to authenticated;
alter policy "public read finished" on public.ingest_runs to anon, authenticated;

do $$
declare
  t text;
begin
  -- donor_matches and ingest_runs are read by column, so they are not in this list.
  for t in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
      and has_table_privilege('anon', c.oid, 'select')
  loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end
$$;
grant select (id, donor_a, donor_b, confidence, method, status, created_at, updated_at)
  on public.donor_matches to authenticated;

-- New tables, views and sequences start closed; a migration grants the access it means to give.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
