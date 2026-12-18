-- Federal and state money are reported under different laws and never summed.
-- Each rollup row now names the jurisdiction whose filings it comes from, so a
-- person with both an FEC committee and an Arizona committee in one cycle gets
-- two rows, and each ingest job only replaces its own jurisdiction's rows.

alter table public.recipient_cycle_totals add column jurisdiction public.jurisdiction not null default 'us';
alter table public.recipient_cycle_totals drop constraint recipient_cycle_totals_pkey;
alter table public.recipient_cycle_totals add primary key (person_id, cycle, jurisdiction);

alter table public.recipient_donor_totals add column jurisdiction public.jurisdiction not null default 'us';
alter table public.recipient_donor_totals drop constraint recipient_donor_totals_pkey;
alter table public.recipient_donor_totals add primary key (person_id, donor_id, cycle, jurisdiction);

alter table public.recipient_spender_totals add column jurisdiction public.jurisdiction not null default 'us';
alter table public.recipient_spender_totals drop constraint recipient_spender_totals_pkey;
alter table public.recipient_spender_totals add primary key (person_id, committee_id, cycle, jurisdiction);

alter table public.recipient_employer_totals add column jurisdiction public.jurisdiction not null default 'us';
alter table public.recipient_employer_totals drop constraint recipient_employer_totals_pkey;
alter table public.recipient_employer_totals add primary key (person_id, cycle, jurisdiction, employer);

comment on column public.recipient_cycle_totals.jurisdiction is
  'Whose filings the row comes from: us for FEC, a state code for a state agency. Rows of different jurisdictions are never added together.';

-- Itemized individual money by the state on each receipt, for the map on the
-- officeholder page. Named and unnamed donors alike; '' means no state filed.
create table public.recipient_state_totals (
  person_id uuid not null references public.people (id) on delete cascade,
  cycle public.cycle not null,
  jurisdiction public.jurisdiction not null default 'us',
  state text not null check (state = '' or state ~ '^[a-z]{2}$'),
  direct public.usd not null default 0,
  direct_count integer not null default 0,
  earmarked public.usd not null default 0,
  earmarked_count integer not null default 0,
  as_of date not null,
  source_filing_id text not null,
  primary key (person_id, cycle, jurisdiction, state)
);

alter table public.recipient_state_totals enable row level security;
revoke all on public.recipient_state_totals from anon, authenticated;
grant select on public.recipient_state_totals to anon, authenticated;
create policy "public read" on public.recipient_state_totals for select to anon, authenticated using (true);
