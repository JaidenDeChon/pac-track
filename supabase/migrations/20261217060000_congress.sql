-- Congress.gov ingest: CRS summaries and CBO cost estimates as published, and
-- bookkeeping for incremental loads of bills and roll-call votes.

-- Source material for the reviewed two-line summaries in bill_summaries. These
-- rows are what CRS and CBO published, unedited; nothing here is shown as a
-- pac-track summary.
create table public.bill_documents (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills (id) on delete cascade,
  kind text not null check (kind in ('crs_summary', 'cbo_estimate')),
  -- CRS summary version code, e.g. '00' (introduced). Null for CBO estimates.
  version_code text,
  -- CRS: the action the summary describes, e.g. 'Introduced in House'.
  -- CBO: the estimate's description, e.g. 'As ordered reported by ... on May 13, 2025'.
  action text,
  -- CRS: date of that action. Null for CBO estimates.
  action_on date,
  -- CBO: the estimate's title. Null for CRS summaries.
  title text,
  -- CRS: when the summary was last published. CBO: publication date.
  published_at timestamptz,
  url text not null check (url ~ '^https?://'),
  -- CRS summary text as published (HTML). Null for CBO estimates, which link out.
  text_html text,
  -- Date of the Congress.gov record the row came from.
  as_of date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bill_id, kind, url)
);
comment on table public.bill_documents is
  'CRS summaries and CBO cost estimates from api.congress.gov, as published. Source material for bill_summaries, not summaries themselves.';
create index bill_documents_bill_idx on public.bill_documents (bill_id, kind, published_at desc);
create trigger bill_documents_touch before update on public.bill_documents
  for each row execute function public.touch_updated_at();

alter table public.bill_documents enable row level security;
revoke all on public.bill_documents from anon, authenticated;
grant select on public.bill_documents to anon, authenticated;
create policy "public read" on public.bill_documents for select to anon, authenticated using (true);

-- Incremental load state. Service role only: row-level security on, no grants.
create table public.congress_sync (
  -- An item ('bill/119/hr/2', 'house-vote/119/1/240', 'senate-vote/119/1/5')
  -- or a list cursor ('list:bill/119', 'list:summaries/119').
  item text primary key,
  -- Newest update date the source has reported for the item (for a cursor:
  -- the newest update date read from the list so far).
  seen_update timestamptz not null,
  -- Update date of the item as last loaded in full. Null or older than
  -- seen_update means the item's detail is still to be fetched.
  loaded_update timestamptz,
  -- Bills: number of titles when the titles were last read.
  titles_count integer
);
comment on table public.congress_sync is 'Bookkeeping for the congress-bills and congress-votes ingest jobs.';
create index congress_sync_pending_idx on public.congress_sync (item)
  where loaded_update is null or loaded_update < seen_update;

alter table public.congress_sync enable row level security;
revoke all on public.congress_sync from anon, authenticated;
