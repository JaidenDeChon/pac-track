
    insert into public.people (id, slug, full_name, first_name, last_name) values
      ('00000000-0000-0000-0000-000000000001', 'avery-lane', 'Avery Lane', 'Avery', 'Lane'),
      ('00000000-0000-0000-0000-000000000002', 'blair-moss', 'Blair Moss', 'Blair', 'Moss');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('00000000-0000-0000-0000-000000000001', 'us', 'lower', 'az', '01', 'DEM', '2025-01-03', '2027-01-03'),
      ('00000000-0000-0000-0000-000000000002', 'us', 'upper', 'tx', null, 'REP', '2021-01-03', '2027-01-03');
    insert into public.committees (id, fec_id, slug, name, committee_type, designation, connected_org, state, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-0000000000c1', 'C00000001', 'widget-pac', 'WIDGET WORKERS PAC', 'Q', 'B', 'WIDGET WORKERS UNION', 'dc', '2026-12-01', null),
      ('00000000-0000-0000-0000-0000000000c2', 'C00000002', 'lane-for-congress', 'LANE FOR CONGRESS', 'H', 'P', null, 'az', '2026-12-01', null),
      ('00000000-0000-0000-0000-0000000000c3', 'C00000003', 'state-party', 'STATE PARTY', 'Y', 'U', null, 'tx', '2026-12-01', null);
    insert into public.committee_candidates (committee_id, person_id, cycle, designation) values
      ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000001', 2026, 'P');
    insert into public.donors (id, slug, kind, name, committee_id) values
      ('00000000-0000-0000-0000-0000000000d1', 'widget-pac', 'committee', 'WIDGET WORKERS PAC', '00000000-0000-0000-0000-0000000000c1'),
      ('00000000-0000-0000-0000-0000000000d2', 'lane-for-congress', 'committee', 'LANE FOR CONGRESS', '00000000-0000-0000-0000-0000000000c2'),
      ('00000000-0000-0000-0000-0000000000d3', 'state-party', 'committee', 'STATE PARTY', '00000000-0000-0000-0000-0000000000c3');
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, jfc, jfc_count, first_on, last_on, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2024, 'us', 5000, 1, 0, 0, '2024-03-01', '2024-03-01', '2024-12-31', '900'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 10000, 2, 1500, 1, '2025-04-01', '2026-06-01', '2026-12-13', '1200'),
      ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 2500, 1, 0, 0, '2026-02-10', '2026-02-10', '2026-12-13', '1199'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 900000, 3, 0, 0, '2025-05-01', '2026-01-01', '2026-12-13', '1210'),
      ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 2000, 1, 0, 0, '2026-03-01', '2026-03-01', '2026-12-13', '1211'),
      ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d3', 2026, 'us', 5000, 1, 0, 0, '2026-03-05', '2026-03-05', '2026-12-13', '1220');
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, contributed_on, filing_id, source_txn_id, as_of) values
      (2026, '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 5000, '2025-04-01', '1100', 'fec-1', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 5000, '2026-06-01', '1200', 'fec-2', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1', 2500, '2026-02-10', '1199', 'fec-3', '2026-12-13'),
      (2026, '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', 900000, '2026-01-01', '1210', 'fec-4', '2026-12-13');
    insert into public.recipient_spender_totals (person_id, committee_id, cycle, jurisdiction, supports, supports_count, opposes, opposes_count, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 2026, 'us', 7000, 2, 0, 0, '2026-12-19', '1300'),
      ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 2026, 'us', 0, 0, 3000, 1, '2026-12-19', '1301');
    insert into public.outside_spending (cycle, spender_committee_id, candidate_person_id, stance, amount, disseminated_on, filing_id, source_txn_id, as_of) values
      (2026, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 'supports', 7000, '2026-10-02', '1300', 'ie-1', '2026-12-19'),
      (2026, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000002', 'opposes', 3000, '2026-10-05', '1301', 'ie-2', '2026-12-19');
  
;insert into public.races (id, jurisdiction, state, chamber, district, year, office_slug) values
 ('00000000-0000-0000-0000-0000000000a1','us','az','lower','01',2026,'house-01');
insert into public.candidacies (race_id, person_id, party, status) values
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000001','DEM','incumbent'),('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000002','REP','challenger');
-- The GENIUS Act and two other bills, as the live search finds them.
insert into public.bills (jurisdiction, session, bill_type, number, slug, title, short_title, introduced_on, source_url, as_of) values
 ('us','119','s',1582,'s-1582','Guiding and Establishing National Innovation for U.S. Stablecoins Act','GENIUS Act','2025-05-01','https://www.congress.gov','2026-12-01'),
 ('us','119','s',919,'s-919','GENIUS Act of 2025',null,'2025-03-10','https://www.congress.gov','2026-12-01'),
 ('us','119','s',394,'s-394','GENIUS Act of 2025',null,'2025-02-04','https://www.congress.gov','2026-12-01');
