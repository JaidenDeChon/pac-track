-- Made-up people, groups, donors and messages.
insert into public.admins (user_id, display_name, role) select id, 'Sample Admin', 'maintainer' from auth.users where email = 'admin@example.test';
insert into public.admins (user_id, display_name, role) select id, 'Second Reviewer', 'reviewer' from auth.users where email = 'reviewer@example.test';
insert into public.people (id, slug, full_name, first_name, last_name) values
 ('30000000-0000-4000-8000-000000000001', 'nora-field', 'Nora Field', 'Nora', 'Field'),
 ('30000000-0000-4000-8000-000000000002', 'owen-marsh', 'Owen Marsh', 'Owen', 'Marsh');
insert into public.person_ids (scheme, value, person_id) values
 ('fec_candidate', 'H2CA36001', '30000000-0000-4000-8000-000000000001'), ('fec_candidate', 'H0CA36011', '30000000-0000-4000-8000-000000000001'),
 ('fec_candidate', 'H6FL24999', '30000000-0000-4000-8000-000000000002');
insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
 ('30000000-0000-4000-8000-000000000001', 'us', 'lower', 'ca', '36', 'DEM', '2025-01-03', '2027-01-03'),
 ('30000000-0000-4000-8000-000000000001', 'us', 'lower', 'ca', '36', 'DEM', '2023-01-03', '2025-01-03'),
 ('30000000-0000-4000-8000-000000000002', 'us', 'lower', 'fl', '17', 'REP', '2003-01-07', '2011-01-03');
insert into public.races (id, jurisdiction, state, chamber, district, year, office_slug) values
 ('31000000-0000-4000-8000-000000000001', 'us', 'fl', 'lower', '24', 2026, 'house-24');
insert into public.candidacies (race_id, person_id, party, status) values ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'REP', 'challenger');
insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of) values
 ('fec_candidate', 'H0CA36011', '30000000-0000-4000-8000-000000000001', 'party_differs', 'FEC filing H0CA36011 lists the Republican Party, while this person''s other records list the Democratic Party. It may belong to someone else with the same name.', 'fec-candidates', '2026-12-17'),
 ('fec_candidate', 'H6FL24999', '30000000-0000-4000-8000-000000000002', 'listed_on_thin_evidence', 'This FEC filing is linked to this member on the name, the committee name and a mailing address only.', 'fec-candidates', '2026-12-17');
insert into public.recipient_cycle_totals (person_id, cycle, direct_individual, direct_individual_count, direct_pac, direct_pac_count, direct_as_of, direct_filing_id)
 values ('30000000-0000-4000-8000-000000000001', 2026, 412300, 510, 98000, 41, '2026-12-14', '1849570');
insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values
 ('40000000-0000-4000-8000-000000000001', 'C00000001', 'example-builders-pac', 'Example Builders PAC', 'Q', '2026-10-15', '1849570');
insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, source_url, as_of) values
 ('50000000-0000-4000-8000-000000000001', 'us', '119', 'hr', 9999, 'hr-9999', 'Sample Housing Supply Act', 'https://www.congress.gov/', '2026-12-01');
insert into public.sources (id, url, kind, title) values
 ('10000000-0000-4000-8000-000000000001', 'https://example.org/scorecard-2026', 'scorecard', '2026 legislative scorecard'),
 ('10000000-0000-4000-8000-000000000002', 'https://example.org/statement', 'press_release', 'Statement on the vote'),
 ('10000000-0000-4000-8000-000000000003', 'https://example.org/crs', 'crs_summary', 'CRS summary');
insert into public.source_snapshots (id, source_id, archive_path, sha256, fetched_at) values
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'archives/a.html', repeat('a', 64), '2026-12-20'),
 ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'archives/c.html', repeat('c', 64), '2026-12-20');
insert into public.tags (id, issue_slug, holder_committee_id, stance, bill_id, evidence_source_id, evidence_snapshot_id, evidence_excerpt, evidence_locator, evidence_date, verification_status, last_verified_at, created_at) values
 ('60000000-0000-4000-8000-000000000001', 'housing', '40000000-0000-4000-8000-000000000001', 'supports', '50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'We support H.R. 9999 and will score the vote on final passage.', 'Item 4', '2026-03-02', 'confirmed', '2026-12-21', '2026-12-20');
insert into public.review_events (tag_id, event, actor_kind, notes, created_at) values
 ('60000000-0000-4000-8000-000000000001', 'proposed', 'public', null, '2026-12-20'), ('60000000-0000-4000-8000-000000000001', 'agent_confirmed', 'agent', 'The scorecard lists the bill as item 4.', '2026-12-21');
insert into public.tags (id, issue_slug, holder_person_id, stance, policy, evidence_source_id, created_at) values
 ('60000000-0000-4000-8000-000000000002', 'housing', '30000000-0000-4000-8000-000000000001', 'opposes', 'a federal cap on rent increases', '10000000-0000-4000-8000-000000000002', '2026-12-22');
insert into public.bill_summaries (id, bill_id, does_line, cost_line, created_at) values
 ('61000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Would let cities use federal grants to pay for permitting staff.', 'CBO has not published an estimate.', '2026-12-21');
insert into public.bill_summary_sources values ('61000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003');
insert into public.suggestions (id, kind, page_url, source_url, message, contact_email, created_at) values
 ('80000000-0000-4000-8000-000000000001', 'error', '/officials/nora-field', 'https://example.org/roster', 'The page lists District 36. The clerk''s roster shows District 38 since the last session.', 'reader@example.org', '2026-12-20'),
 ('80000000-0000-4000-8000-000000000004', 'response', '/officials/owen-marsh', null, 'The office of Owen Marsh asks that the 2010 statement be quoted in full.', 'press@example.org', '2026-12-23');
insert into public.suggestions (id, kind, source_url, message, holder_name, holder_committee_id, stance, policy, bill_id, issue_slug, created_at) values
 ('80000000-0000-4000-8000-000000000002', 'tag', 'https://example.org/scorecard-2026', 'Item 4 of the scorecard.', 'Example Builders PAC', '40000000-0000-4000-8000-000000000001', 'supports', 'Sample Housing Supply Act', '50000000-0000-4000-8000-000000000001', 'housing', '2026-12-21');
insert into public.donors (id, slug, kind, name, employer, occupation, city, state, source_key) values
 ('70000000-0000-4000-8000-000000000001', 'jane-doe', 'individual', 'DOE, JANE', 'ACME CORP', 'ENGINEER', 'TEMPE', 'az', 'fec-indiv:1'),
 ('70000000-0000-4000-8000-000000000002', 'j-doe', 'individual', 'DOE, J', 'ACME INC', null, 'TEMPE', 'az', 'fec-indiv:2'),
 ('70000000-0000-4000-8000-000000000003', 'john-roe', 'individual', 'ROE, JOHN', 'GLOBEX', 'MANAGER', 'RENO', 'nv', 'fec-indiv:3'),
 ('70000000-0000-4000-8000-000000000004', 'john-roe-jr', 'individual', 'ROE, JOHN JR', 'GLOBEX', null, 'RENO', 'nv', 'fec-indiv:4');
insert into public.recipient_donor_totals (person_id, donor_id, cycle, direct, direct_count, earmarked, earmarked_count, first_on, last_on, as_of, source_filing_id) values
 ('30000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 2026, 2500, 2, 1200, 3, '2025-03-01', '2025-09-01', '2026-12-14', '1849570'),
 ('30000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002', 2026, 1000, 1, 0, 0, '2025-05-01', '2025-05-01', '2026-12-14', '1849999'),
 ('30000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000003', 2026, 3300, 1, 0, 0, '2025-05-01', '2025-05-01', '2026-12-14', '1850001'),
 ('30000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000004', 2026, 1500, 1, 0, 0, '2025-06-01', '2025-06-01', '2026-12-14', '1850002');
insert into public.donor_matches (donor_a, donor_b, confidence, method, status, evidence, created_at) values
 ('70000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000002', 0.8, 'rule', 'proposed', '{"rules":1,"score":0.8,"parts":[{"rule":"first name initial","weight":0.3},{"rule":"same city","weight":0.2,"detail":"TEMPE"},{"rule":"same employer","weight":0.2,"detail":"ACME"},{"rule":"same recipient","weight":0.1}]}', '2026-12-21'),
 ('70000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000004', 0.95, 'rule', 'active', '{"rules":1,"score":0.95,"parts":[{"rule":"first name","weight":0.55},{"rule":"same city","weight":0.2,"detail":"RENO"},{"rule":"same employer","weight":0.2,"detail":"GLOBEX"}]}', '2026-12-21');
insert into public.donor_match_reports (match_id, message, page_url, created_at) select id, 'These are a father and son who work at the same company.', 'https://pac-track.com/officials/owen-marsh', '2026-12-22' from public.donor_matches where status = 'active';
