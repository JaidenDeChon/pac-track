-- Temporary (PR 58 screenshots): how this PR's ingest loads the same transfer, in its own figure.
update public.recipient_cycle_totals set own_committee_transfers = 25000, own_committee_transfers_count = 1,
    own_transfers_as_of = '2026-12-13', own_transfers_filing_id = '1202'
  where person_id = '00000000-0000-0000-0000-000000000001' and cycle = 2026 and jurisdiction = 'us';
