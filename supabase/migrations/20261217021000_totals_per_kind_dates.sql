-- Each kind of money in recipient_cycle_totals gets its own data date and latest
-- filing, so the job that loads one kind never stamps another. A null as_of
-- means that kind has not been loaded for the row; the app shows nothing for it.
alter table public.recipient_cycle_totals
  drop column as_of,
  drop column source_filing_id,
  add column direct_as_of date,
  add column direct_filing_id text,
  add column earmarked_as_of date,
  add column earmarked_filing_id text,
  add column outside_as_of date,
  add column outside_filing_id text;

comment on table public.recipient_cycle_totals is
  'Per person and cycle. direct_* (individual, PAC, party), earmarked and outside_* are separate amounts, each with its own as_of and filing; never add them together.';
