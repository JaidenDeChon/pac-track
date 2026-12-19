-- Freshness checks for the nightly ingest. Each source (an ingest job) has two
-- limits: how long since its last successful run, and how old the data that
-- run loaded may be (ingest_runs.data_as_of, e.g. the FEC file's date). After
-- every run, ingest/run.ts reads ingest_freshness and alerts on stale sources;
-- the Coverage page can read the same view.

create table public.ingest_expectations (
  source text primary key,
  max_run_age_hours integer not null check (max_run_age_hours > 0),
  -- Null: the data date is not checked (the source sends none, so it is the run date).
  max_data_age_days integer check (max_data_age_days > 0),
  note text
);

alter table public.ingest_expectations enable row level security;
revoke all on public.ingest_expectations from anon, authenticated;
grant select on public.ingest_expectations to anon, authenticated;
create policy "public read" on public.ingest_expectations for select to anon, authenticated using (true);

-- Every job runs nightly, so 36 hours allows one late run but not a missed night.
insert into public.ingest_expectations (source, max_run_age_hours, max_data_age_days, note) values
  ('legislators', 36, null, 'GitHub sends no Last-Modified date, so the data date is the run date.'),
  ('fec-candidates', 36, 10, 'FEC candidate master; the FEC refreshes it several times a week.'),
  ('fec-committees', 36, 10, 'FEC committee master and linkage files; refreshed several times a week.'),
  ('fec-outside-spending', 36, 4, 'FEC 24/48-hour independent expenditure file; refreshed daily.'),
  ('fec-contributions', 36, 10, 'FEC indiv and pas2 files; the FEC rebuilds indiv weekly, on Sundays.'),
  ('fec-summaries', 36, 10, 'FEC candidate summary files (webl, weball); refreshed several times a week.'),
  ('az-contributions', 36, null, 'See The Money sends no data date, so the data date is the run date.'),
  ('congress-bills', 36, 14, 'Newest bill update date on api.congress.gov.'),
  ('congress-votes', 36, 45, 'Newest roll call; none during recesses, which can run five weeks.'),
  ('lda', 36, 14, 'Newest filing posted on lda.gov.');

-- One row per expected source: its last successful run and whether it is
-- stale. security_invoker: readers see it through their own access to
-- ingest_runs (finished runs only, no error text).
create view public.ingest_freshness with (security_invoker = true) as
with latest as (
  select distinct on (source) source, finished_at, data_as_of
  from public.ingest_runs
  where status = 'succeeded'
  order by source, finished_at desc
)
select e.source, e.max_run_age_hours, e.max_data_age_days,
  l.finished_at as last_succeeded_at, l.data_as_of,
  (l.finished_at is null or l.finished_at < now() - make_interval(hours => e.max_run_age_hours)) as run_stale,
  (e.max_data_age_days is not null
    and (l.data_as_of is null or l.data_as_of < (now() at time zone 'utc')::date - e.max_data_age_days)) as data_stale
from public.ingest_expectations e
left join latest l using (source);

grant select on public.ingest_freshness to anon, authenticated;

comment on view public.ingest_freshness is
  'Per ingest source: last successful run, its data date, and whether either is older than ingest_expectations allows.';
