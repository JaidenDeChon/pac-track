-- FEC candidate ingest.
--
-- The FEC candidate master file has no ballot data, so whether a candidate is
-- on the ballot is unknown until a ballot source says so. Null means unknown.
alter table public.candidacies
  alter column on_ballot drop not null,
  alter column on_ballot set default null;

comment on column public.candidacies.on_ballot is
  'True or false once a ballot source confirms it; null means unknown (FEC filings carry no ballot data).';
