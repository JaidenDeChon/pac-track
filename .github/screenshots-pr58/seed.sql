-- Temporary (PR 58 screenshots): sample data from test/db/official-record.test.ts, plus one transfer
-- from the sample candidate's own earlier campaign committee (LANE FOR SENATE, $25,000).
insert into public.people (id, slug, full_name, first_name, last_name) values
  ('00000000-0000-0000-0000-000000000001', 'avery-lane', 'Avery Lane', 'Avery', 'Lane');
insert into public.person_ids (scheme, value, person_id) values
  ('fec_candidate', 'H6ZZ01001', '00000000-0000-0000-0000-000000000001'),
  ('fec_candidate', 'H0ZZ01002', '00000000-0000-0000-0000-000000000001'),
  ('bioguide', 'L000999', '00000000-0000-0000-0000-000000000001');
insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
  ('00000000-0000-0000-0000-000000000001', 'us', 'lower', 'az', '01', 'DEM', '2025-01-03', '2027-01-03');
insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of, status) values
  ('fec_candidate', 'H6ZZ01001', '00000000-0000-0000-0000-000000000001', 'party_differs', 'Open doubt.', 'fec', '2026-12-01', 'open'),
  ('fec_candidate', 'H0ZZ01002', '00000000-0000-0000-0000-000000000001', 'party_differs', 'Settled doubt.', 'fec', '2026-12-01', 'confirmed');

insert into public.committees (id, fec_id, slug, name, committee_type, state, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-0000000000c1', 'C00000001', 'lane-for-congress', 'LANE FOR CONGRESS', 'H', 'az', '2026-12-01', '1'),
  ('00000000-0000-0000-0000-0000000000c2', 'C00000002', 'widget-pac', 'WIDGET WORKERS PAC', 'Q', 'dc', '2026-12-01', '1'),
  ('00000000-0000-0000-0000-0000000000c3', 'C00000003', 'state-party', 'STATE PARTY', 'Y', 'az', '2026-12-01', '1'),
  ('00000000-0000-0000-0000-0000000000c4', 'C00000004', 'outside-group', 'OUTSIDE GROUP', 'O', 'dc', '2026-12-01', '1');
insert into public.committees (id, jurisdiction, slug, name, filer_type, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-0000000000c5', 'az', 'az-builders', 'AZ BUILDERS PAC', 'pac', '2026-12-01', '1');
insert into public.committee_candidates (committee_id, person_id, cycle, designation) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 2026, 'P'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 2024, 'P');

insert into public.donors (id, slug, kind, name, committee_id) values
  ('00000000-0000-0000-0000-0000000000d1', 'widget-pac', 'committee', 'WIDGET WORKERS PAC', '00000000-0000-0000-0000-0000000000c2'),
  ('00000000-0000-0000-0000-0000000000d2', 'state-party', 'committee', 'STATE PARTY', '00000000-0000-0000-0000-0000000000c3'),
  ('00000000-0000-0000-0000-0000000000d5', 'az-builders', 'committee', 'AZ BUILDERS PAC', '00000000-0000-0000-0000-0000000000c5');
insert into public.donors (id, slug, kind, name, employer, state) values
  ('00000000-0000-0000-0000-0000000000d3', 'jo-direct', 'individual', 'DIRECT, JO', 'ACME', 'az'),
  ('00000000-0000-0000-0000-0000000000d4', 'kim-conduit', 'individual', 'CONDUIT, KIM', 'NONE', 'ca');

insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction,
    direct_individual, direct_individual_count, direct_pac, direct_pac_count, direct_party, direct_party_count,
    direct_as_of, direct_filing_id, earmarked, earmarked_count, earmarked_as_of, earmarked_filing_id,
    outside_support, outside_support_count, outside_oppose, outside_oppose_count, outside_as_of, outside_filing_id) values
  ('00000000-0000-0000-0000-000000000001', 2024, 'us', 1000, 1, 5000, 1, 0, 0, '2024-12-31', '900', 0, 0, null, null, 0, 0, 0, 0, null, null),
  ('00000000-0000-0000-0000-000000000001', 2026, 'us', 4000, 3, 10000, 2, 2500, 1, '2026-12-13', '1200', 2000, 2, '2026-12-13', '1201',
    7000, 2, 3000, 1, '2026-12-19', '1300');
insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction, direct_pac, direct_pac_count, direct_as_of, direct_filing_id) values
  ('00000000-0000-0000-0000-000000000001', 2026, 'az', 800, 1, '2026-12-18', 'az-7');

insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2024, 'us', 5000, 1, 0, 0, '2024-12-31', '900'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 10000, 2, 0, 0, '2026-12-13', '1200'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 2500, 1, 0, 0, '2026-12-13', '1199'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d3', 2026, 'us', 1500, 1, 0, 0, '2026-12-13', '1150'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 2026, 'us', 0, 0, 1200, 1, '2026-12-13', '1201'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d5', 2026, 'az', 800, 1, 0, 0, '2026-12-18', 'az-7');
insert into public.recipient_employer_totals (person_id, cycle, jurisdiction, employer, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'ACME', 1500, 1, 0, 0, '2026-12-13', '1200'),
  ('00000000-0000-0000-0000-000000000001', 2026, 'us', '', 1000, 1, 800, 1, '2026-12-13', '1201');
insert into public.recipient_state_totals (person_id, cycle, jurisdiction, state, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'az', 4000, 3, 0, 0, '2026-12-13', '1200'),
  ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'ca', 0, 0, 2000, 2, '2026-12-13', '1201');
insert into public.recipient_spender_totals (person_id, committee_id, cycle, jurisdiction, supports, supports_count, opposes, opposes_count, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c4', 2026, 'us', 7000, 2, 3000, 1, '2026-12-19', '1300');
insert into public.fec_candidate_summaries (person_id, cycle, fec_candidate_id, coverage_end_on, receipts, individual_contributions, committee_contributions, as_of, source_file) values
  ('00000000-0000-0000-0000-000000000001', 2026, 'H6ZZ01001', '2026-09-30', 20000, 15000, 5000, '2026-12-19', 'weball26');
  
insert into public.committees (id, fec_id, slug, name, committee_type, state, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-0000000000c6', 'C00000006', 'lane-for-senate', 'LANE FOR SENATE', 'S', 'az', '2026-12-01', '1');
insert into public.committee_candidates (committee_id, person_id, cycle, designation) values
  ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-000000000001', 2024, 'P');
insert into public.donors (id, slug, kind, name, committee_id) values
  ('00000000-0000-0000-0000-0000000000d6', 'lane-for-senate', 'committee', 'LANE FOR SENATE', '00000000-0000-0000-0000-0000000000c6');
