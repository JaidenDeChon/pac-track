-- The FEC candidate IDs behind each committee link. One person can run under two IDs (House and
-- Senate) with one campaign committee; the IDs let their report totals be matched by committee
-- instead of by equal amounts. ingest/jobs/fec-committees.ts fills them on its next run.

alter table public.committee_candidates add column fec_candidate_ids text[] not null default '{}';
comment on column public.committee_candidates.fec_candidate_ids is
  'FEC candidate IDs of this person that the FEC links to this committee in the cycle. Empty for state committees, and until the committees are next loaded.';
