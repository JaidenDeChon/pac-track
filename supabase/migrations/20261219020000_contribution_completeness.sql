-- More kinds of federal campaign money, each its own figure with its own data
-- date and latest filing. None of them is ever added to another figure.
--
--   candidate_contributions    the candidate's own money given to the campaign (15C)
--   candidate_loans            loans from the candidate to the campaign (16C)
--   candidate_loan_repayments  loan repayments from the campaign to the candidate (20C)
--   jfc_transfers              transfers in from joint fundraising committees (18G from a committee designated J)
--   coordinated_party          coordinated party expenditures on the candidate's behalf (24C), spent by the party
--
-- The three self-funding figures share self_as_of and self_filing_id.
alter table public.recipient_cycle_totals
  add column candidate_contributions public.usd not null default 0,
  add column candidate_contributions_count integer not null default 0,
  add column candidate_loans public.usd not null default 0,
  add column candidate_loans_count integer not null default 0,
  add column candidate_loan_repayments public.usd not null default 0,
  add column candidate_loan_repayments_count integer not null default 0,
  add column self_as_of date,
  add column self_filing_id text,
  add column jfc_transfers public.usd not null default 0,
  add column jfc_transfers_count integer not null default 0,
  add column jfc_as_of date,
  add column jfc_filing_id text,
  add column coordinated_party public.usd not null default 0,
  add column coordinated_party_count integer not null default 0,
  add column coordinated_as_of date,
  add column coordinated_filing_id text;

comment on table public.recipient_cycle_totals is
  'Per person, cycle and jurisdiction. direct_* (individual, PAC, party), earmarked, outside_*, the candidate''s own money and loans, jfc_transfers and coordinated_party are separate amounts, each with its own as_of and filing; never add them together.';
comment on column public.recipient_cycle_totals.jfc_transfers is
  'Transfers from joint fundraising committees, as reported by the candidate''s committee (18G). The contributors behind them are memo entries (15J, 18J); committee shares are in recipient_donor_totals.jfc.';
comment on column public.recipient_cycle_totals.coordinated_party is
  'Coordinated party expenditures (24C): spent by a party committee in coordination with the campaign, not received by it.';

-- A committee donor's share of joint fundraising transfers to the recipient,
-- from the recipient's own memo entries (18J). Kept apart from direct.
alter table public.recipient_donor_totals
  add column jfc public.usd not null default 0,
  add column jfc_count integer not null default 0;

comment on column public.recipient_donor_totals.jfc is
  'Committee donors only: the share of the donor''s gifts to joint fundraising committees that reached the recipient, from the recipient''s 18J memo entries. Never added to direct.';
comment on column public.recipient_donor_totals.direct is
  'Net of refunds and voids in the cycle. Can be below zero when a refund or void in this cycle returns a gift from an earlier one; the app shows such rows as refunds, not as givers.';

-- The FEC candidate summary file (weball): each candidate committee's own
-- report totals for the two-year period, as computed by the FEC. These are the
-- campaign's figures, not sums of itemized rows, and are shown beside them,
-- never added to them or subtracted from them.
create table public.fec_candidate_summaries (
  person_id uuid not null references public.people (id) on delete cascade,
  cycle public.cycle not null,
  fec_candidate_id text not null check (fec_candidate_id ~ '^[HSP][0-9A-Z]{8}$'),
  coverage_end_on date,
  receipts public.usd not null default 0,
  individual_contributions public.usd not null default 0,
  committee_contributions public.usd not null default 0,
  party_contributions public.usd not null default 0,
  candidate_contributions public.usd not null default 0,
  candidate_loans public.usd not null default 0,
  other_loans public.usd not null default 0,
  candidate_loan_repayments public.usd not null default 0,
  other_loan_repayments public.usd not null default 0,
  transfers_from_authorized public.usd not null default 0,
  transfers_to_authorized public.usd not null default 0,
  individual_refunds public.usd not null default 0,
  committee_refunds public.usd not null default 0,
  disbursements public.usd not null default 0,
  cash_start public.usd not null default 0,
  cash_end public.usd not null default 0,
  debts public.usd not null default 0,
  as_of date not null,
  source_file text not null,
  primary key (person_id, cycle, fec_candidate_id)
);

comment on table public.fec_candidate_summaries is
  'FEC candidate summary file (weball): report totals through coverage_end_on, as the FEC computes them from the campaign''s reports. Each column is its own figure. individual_contributions includes itemized, unitemized and earmarked individual money and is never combined with the itemized rollups.';

alter table public.fec_candidate_summaries enable row level security;
revoke all on public.fec_candidate_summaries from anon, authenticated;
grant select on public.fec_candidate_summaries to anon, authenticated;
create policy "public read" on public.fec_candidate_summaries for select to anon, authenticated using (true);
