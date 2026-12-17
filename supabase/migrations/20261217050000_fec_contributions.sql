-- Keys and nullability for the FEC contributions ingest (ingest/jobs/fec-contributions.ts).

-- Individual donors are matched by an exact key (normalized name and ZIP5) in
-- this first pass of entity resolution. The key lets each nightly run update
-- the same donor row, so slugs and links stay stable. Admin-created donors and
-- committee donors (matched by committee_id) have no key. The key is stored as
-- an MD5 hash because donors is public and the ZIP code is not shown.
alter table public.donors add column source_key text unique;
comment on column public.donors.source_key is
  'Exact-match key from the ingest: fec-indiv: plus the MD5 of normalized name|ZIP5. Null for donors not created by key.';

-- The recipient's report names the conduit in each earmarked entry, but a few
-- entries name none, or name a conduit that is not a registered committee
-- (a payment processor or an LLC). Those rows keep a null conduit.
alter table public.conduit_earmarks alter column conduit_committee_id drop not null;
comment on column public.conduit_earmarks.conduit_committee_id is
  'Conduit committee named in the recipient''s report. Null when the entry names no registered committee.';

-- The nightly ingest replaces each cycle's rows; these keep its deletes cheap.
create index contributions_cycle_idx on public.contributions (cycle);
create index conduit_earmarks_cycle_idx on public.conduit_earmarks (cycle);

comment on column public.recipient_employer_totals.employer is
  'Normalized employer as filed. An empty string means the filing listed none.';
