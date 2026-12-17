-- Keys the nightly ingest upserts on.

-- One row per term: a person starts a given seat on a given date once.
alter table public.terms
  add constraint terms_person_chamber_start unique (person_id, jurisdiction, chamber, start_date);

-- Committee details come from the FEC committee master file, which has no
-- filing ID; as_of is that file's date.
alter table public.committees alter column source_filing_id drop not null;
comment on column public.committees.as_of is 'Date of the FEC committee master file the row came from.';
