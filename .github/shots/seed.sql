-- Made-up records for the screenshots.
insert into public.people (id, slug, full_name, first_name, last_name) values
  ('20000000-0000-4000-8000-000000000001', 'nora-field', 'Nora Field', 'Nora', 'Field');
insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
  ('20000000-0000-4000-8000-000000000001', 'us', 'lower', 'ca', '36', 'DEM', '2025-01-03', '2027-01-03');
insert into public.person_ids (scheme, value, person_id) values ('fec_candidate', 'H0CA36011', '20000000-0000-4000-8000-000000000001');
insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of) values
  ('fec_candidate', 'H0CA36011', '20000000-0000-4000-8000-000000000001', 'party_differs', 'FEC filing H0CA36011 lists another party. It may belong to someone else with the same name.', 'fec', '2026-12-17');
insert into public.committees (id, fec_id, slug, name, committee_type, designation, state, as_of, source_filing_id) values
  ('40000000-0000-4000-8000-000000000001', 'C00000001', 'example-housing-pac', 'Example Housing PAC', 'Q', 'B', 'dc', '2026-12-01', 'FEC-1'),
  ('40000000-0000-4000-8000-000000000002', 'C00000002', 'example-housing-action', 'Example Housing Action', 'O', 'U', 'va', '2026-12-01', 'FEC-2');
insert into public.bills (jurisdiction, session, bill_type, number, slug, title, source_url, as_of, introduced_on) values
  ('us', '119', 'hr', 9999, 'hr-9999', 'Example Housing Act', 'https://www.congress.gov', '2026-12-01', '2026-01-10');
