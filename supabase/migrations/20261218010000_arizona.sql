-- Arizona campaign finance from See The Money (Arizona Secretary of State),
-- loaded by ingest/jobs/az-contributions.ts, and official websites for the
-- officeholder page.
--
-- Arizona money uses the same tables as federal money, with jurisdiction 'az'
-- on committees. Direct contributions stay the only kind Arizona reports to
-- candidates: Arizona filings have no conduit earmarks, and independent
-- expenditures are a later job. Nothing here adds kinds together.

-- Committees ------------------------------------------------------------------

alter table public.committees
  add column state_filer_id text,
  add column filer_type text check (filer_type in ('candidate', 'pac', 'party', 'other')),
  add column office_name text,
  add column source_key text unique;

create unique index committees_state_filer_idx
  on public.committees (jurisdiction, state_filer_id) where state_filer_id is not null;

comment on column public.committees.state_filer_id is
  'State filer ID, e.g. the Arizona Secretary of State committee ID. Null for federal committees.';
comment on column public.committees.filer_type is
  'State filer type (candidate, pac, party). Federal committees use committee_type (FEC letter) instead.';
comment on column public.committees.office_name is
  'Office a state candidate committee was formed for, as registered, e.g. "State Senator - District No. 1".';
comment on column public.committees.source_key is
  'Ingest key for committees with no filer ID: az-name: plus the normalized name of a PAC or party named only in a candidate''s report.';

-- People ------------------------------------------------------------------------

alter table public.person_ids drop constraint person_ids_scheme_check;
alter table public.person_ids add constraint person_ids_scheme_check check (scheme in (
  'bioguide', 'fec_candidate', 'govtrack', 'lis', 'icpsr', 'wikidata',
  'openstates', 'votesmart', 'ballotpedia', 'az_sos'
));
comment on column public.person_ids.value is
  'ID in the scheme. az_sos: the Arizona Secretary of State master committee ID of the person''s candidate committee.';

-- Official website for a term, from congress-legislators (terms[].url).
alter table public.terms add column website text check (website ~ '^https?://');

-- State filings -------------------------------------------------------------------

-- Reports filed with a state, so every Arizona number can name and link its
-- report. Arizona transactions do not carry a report ID: the ingest credits each
-- transaction to the first report the committee filed on or after its date.
create table public.state_filings (
  jurisdiction public.jurisdiction not null,
  filing_id text not null,
  committee_id uuid not null references public.committees (id) on delete cascade,
  name text not null,
  period_end date,
  filed_on date,
  url text check (url ~ '^https?://'),
  as_of date not null,
  primary key (jurisdiction, filing_id)
);
create index state_filings_committee_idx on public.state_filings (committee_id, filed_on);

alter table public.state_filings enable row level security;
revoke all on public.state_filings from anon, authenticated;
grant select on public.state_filings to anon, authenticated;
create policy "public read" on public.state_filings for select to anon, authenticated using (true);
