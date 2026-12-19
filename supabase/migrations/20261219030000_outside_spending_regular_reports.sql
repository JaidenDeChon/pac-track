-- Outside spending now comes from two kinds of FEC report: 24- and 48-hour
-- notices (bulk file) and the Schedule E of regular reports (OpenFEC). A notice
-- restated on a regular report is stored once, as the regular-report row.

alter table public.outside_spending
  add column report_kind text not null default 'notice' check (report_kind in ('notice', 'regular')),
  add column image_number text;

comment on column public.outside_spending.report_kind is
  'notice: a 24- or 48-hour report not yet matched to a regular report. regular: Schedule E of a regular report (Form 3X or Form 5).';
comment on column public.outside_spending.image_number is
  'FEC image number of the page that lists the expenditure, for linking to the filing.';
