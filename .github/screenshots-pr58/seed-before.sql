-- Temporary (PR 58 screenshots): how main's ingest loads the transfer, counted as PAC money.
update public.recipient_cycle_totals set direct_pac = direct_pac + 25000, direct_pac_count = direct_pac_count + 1
  where person_id = '00000000-0000-0000-0000-000000000001' and cycle = 2026 and jurisdiction = 'us';
insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d6', 2026, 'us', 25000, 1, 0, 0, '2026-12-13', '1202');
