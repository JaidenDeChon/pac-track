-- Special elections get their own office slug, so a special and a regular
-- election for one seat in one year no longer share the races key
-- (jurisdiction, state, office_slug, year): /races/ok/senate/2026 is the
-- regular election and /races/ok/senate-special/2026 the special. Regular
-- races keep their URLs.
update public.races set office_slug = office_slug || '-special'
where election_type = 'special' and office_slug !~ '-special$';

alter table public.races add constraint races_special_office_slug
  check ((election_type = 'special') = (office_slug ~ '-special$'));

comment on column public.races.office_slug is
  'Route segment, e.g. ''house-07'' or ''senate'' in /races/az/house-07/2026; a special election adds ''-special'' (''house-07-special'').';
