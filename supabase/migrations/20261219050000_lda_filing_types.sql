-- LDA filings as lda.gov publishes them (checked against
-- lda.gov/api/v1/constants/filing/filingtypes/ and live filing lists, Dec 2026).
--
-- * Termination amendments use '@' in their type (1@, 2@Y, M@, Y@Y ...). The
--   first schema rejected them, so a run stopped at the first one.
-- * A three-character type ending in Y is a report with no lobbying activity
--   (Q1Y, 1TY, 2AY, MMY, YYY ...). It can still report income or expenses.
-- * An amendment is a separate filing with its own UUID. superseded_by points
--   from each earlier filing to the latest filing for the same registrant,
--   client (or lobbyist), year, period and kind; amounts come from filings
--   where it is null. Amounts of an amendment and the filing it amends are
--   never added together.

alter table public.lda_filings drop constraint lda_filings_filing_type_check;
alter table public.lda_filings add constraint lda_filings_filing_type_check
  check (filing_type ~ '^[0-9A-Z@]{1,4}$');
alter table public.lda_contribution_reports drop constraint lda_contribution_reports_filing_type_check;
alter table public.lda_contribution_reports add constraint lda_contribution_reports_filing_type_check
  check (filing_type ~ '^[0-9A-Z@]{1,4}$');

alter table public.lda_filings
  add column no_activity boolean generated always as (filing_type ~ '^[0-9A-Z@]{2}Y$') stored,
  add column superseded_by uuid references public.lda_filings (filing_uuid) on delete set null;
comment on column public.lda_filings.no_activity is
  'Filed as a report with no lobbying activity (filing type ending in Y, e.g. Q1Y). Income or expenses may still be reported.';
comment on column public.lda_filings.superseded_by is
  'Latest filing for the same registrant, client, year, period and kind (registration or report), when this one is not it. Null on the filing in effect.';
create index lda_filings_in_effect_idx on public.lda_filings (client_id, filing_year, filing_period)
  where superseded_by is null;

alter table public.lda_contribution_reports
  add column superseded_by uuid references public.lda_contribution_reports (filing_uuid) on delete set null;
comment on column public.lda_contribution_reports.superseded_by is
  'Latest LD-203 report for the same registrant, lobbyist (or the organization), year and period, when this one is not it. Null on the report in effect.';
create index lda_contribution_reports_in_effect_idx on public.lda_contribution_reports (registrant_id, filing_year)
  where superseded_by is null;
