-- pac-track initial schema.
--
-- Rules this schema keeps (CLAUDE.md, docs/PLAN.md):
-- * Direct contributions, conduit earmarks and outside spending live in separate
--   tables and separate columns. No table or view here adds them together.
-- * Every money row and rollup carries `as_of` (data date) and a source filing ID.
-- * Tags are positions with evidence: an evidence source and, once approved, an
--   archived snapshot.
-- * Public read, admin write. Ingest and agents use the service role, which
--   bypasses row-level security.

-- Types --------------------------------------------------------------------

create domain public.jurisdiction as text check (value ~ '^(us|[a-z]{2})$');
create domain public.state_code as text check (value ~ '^[a-z]{2}$');
create domain public.usd as numeric(14, 2);
-- FEC two-year cycle, named by its even year.
create domain public.cycle as smallint check (value % 2 = 0 and value between 1976 and 2100);
create domain public.slug as text check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
-- FEC party code, e.g. DEM, REP, IND, LIB, GRE.
create domain public.party_code as text check (value ~ '^[A-Z]{3}$');
create domain public.review_status as text
  check (value in ('pending', 'approved', 'rejected', 'retired'));

-- Helpers ------------------------------------------------------------------

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- Admins -------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  role text not null default 'reviewer' check (role in ('maintainer', 'reviewer')),
  created_at timestamptz not null default now()
);
comment on table public.admins is 'Signed-in reviewers. Managed with the service role; no one signs up.';

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;

-- Ingest runs --------------------------------------------------------------

create table public.ingest_runs (
  id bigint generated always as identity primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  data_as_of date,
  rows_written bigint,
  error text
);
create index ingest_runs_source_idx on public.ingest_runs (source, started_at desc);

-- Issues -------------------------------------------------------------------

create table public.issues (
  slug public.slug primary key,
  name text not null unique,
  rank smallint not null unique check (rank > 0)
);

-- Kept in the order of app/utils/issues.ts (Pew rank).
insert into public.issues (slug, name, rank) values
  ('money-in-politics', 'Money in politics', 1),
  ('health-care-costs', 'Health care costs', 2),
  ('cost-of-living', 'Cost of living', 3),
  ('housing', 'Housing & homelessness', 4),
  ('government-ethics', 'Government ethics', 5),
  ('budget-taxes', 'Budget & taxes', 6),
  ('immigration', 'Immigration & border', 7),
  ('drug-addiction', 'Drug addiction', 8),
  ('gun-policy', 'Gun policy', 9),
  ('crime', 'Crime & public safety', 10),
  ('climate-energy', 'Climate & energy', 11),
  ('jobs-wages', 'Jobs & wages', 12);

-- Sources and archived copies -----------------------------------------------

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https?://'),
  kind text not null check (kind in (
    'scorecard', 'press_release', 'congressional_record', 'legislative_journal',
    'verified_account', 'video', 'crs_summary', 'cbo_estimate', 'staff_summary',
    'fiscal_note', 'bill_text', 'filing', 'website', 'news', 'other'
  )),
  publisher text,
  title text,
  published_on date,
  last_checked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.source_snapshots (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  fetched_at timestamptz not null default now(),
  archive_path text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  http_status smallint,
  content_type text
);
comment on column public.source_snapshots.archive_path is 'Supabase Storage path of the archived copy.';
create index source_snapshots_source_idx on public.source_snapshots (source_id, fetched_at desc);

-- People -------------------------------------------------------------------

create table public.people (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  full_name text not null,
  first_name text,
  last_name text not null,
  suffix text,
  nickname text,
  photo_path text,
  photo_credit text,
  photo_source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger people_touch before update on public.people
  for each row execute function public.touch_updated_at();

-- Cross-source IDs. FEC candidate IDs and Bioguide IDs redirect to the slug.
create table public.person_ids (
  scheme text not null check (scheme in (
    'bioguide', 'fec_candidate', 'govtrack', 'lis', 'icpsr', 'wikidata',
    'openstates', 'votesmart', 'ballotpedia'
  )),
  value text not null,
  person_id uuid not null references public.people (id) on delete cascade,
  primary key (scheme, value)
);
create index person_ids_person_idx on public.person_ids (person_id);

-- Offices held. A person with no open term and no current candidacy is former.
create table public.terms (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  jurisdiction public.jurisdiction not null,
  chamber text not null check (chamber in ('lower', 'upper')),
  state public.state_code not null,
  district text,
  party public.party_code,
  start_date date not null,
  end_date date,
  check (end_date is null or end_date >= start_date)
);
create index terms_person_idx on public.terms (person_id, start_date desc);
create index terms_seat_idx on public.terms (jurisdiction, chamber, state, district);

-- Races --------------------------------------------------------------------

create table public.races (
  id uuid primary key default gen_random_uuid(),
  jurisdiction public.jurisdiction not null,
  state public.state_code not null,
  chamber text not null check (chamber in ('lower', 'upper')),
  district text,
  year smallint not null check (year between 1976 and 2100),
  election_type text not null default 'general'
    check (election_type in ('general', 'special', 'primary', 'runoff')),
  election_date date,
  -- Route segment, e.g. 'house-07' or 'senate' in /races/az/house-07/2026.
  office_slug public.slug not null,
  unique (jurisdiction, state, office_slug, year)
);

create table public.candidacies (
  race_id uuid not null references public.races (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  party public.party_code,
  status text not null check (status in ('incumbent', 'challenger', 'open_seat')),
  on_ballot boolean not null default true,
  withdrew_on date,
  result text check (result in ('won', 'lost')),
  primary key (race_id, person_id)
);
create index candidacies_person_idx on public.candidacies (person_id);

-- Committees ---------------------------------------------------------------

create table public.committees (
  id uuid primary key default gen_random_uuid(),
  jurisdiction public.jurisdiction not null default 'us',
  fec_id text unique check (fec_id ~ '^C[0-9]{8}$'),
  slug public.slug not null unique,
  name text not null,
  -- FEC Form 1 fields.
  committee_type text check (committee_type ~ '^[A-Z]$'),
  designation text check (designation ~ '^[A-Z]$'),
  org_type text check (org_type ~ '^[A-Z]$'),
  connected_org text,
  party public.party_code,
  state public.state_code,
  website text,
  -- Logo from the PAC's own site; cleared on a takedown request.
  logo_path text,
  logo_source_url text,
  logo_removed_at timestamptz,
  as_of date not null,
  source_filing_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger committees_touch before update on public.committees
  for each row execute function public.touch_updated_at();

-- Candidate committees (principal campaign, authorized, leadership PAC).
create table public.committee_candidates (
  committee_id uuid not null references public.committees (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  cycle public.cycle not null,
  designation text not null check (designation ~ '^[A-Z]$'),
  primary key (committee_id, person_id, cycle)
);
create index committee_candidates_person_idx on public.committee_candidates (person_id, cycle);

-- Donors -------------------------------------------------------------------

-- Individuals appear only when they give $1,000 or more to one recipient in a
-- cycle; smaller amounts are kept as employer totals. Ingest enforces this.
create table public.donors (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  kind text not null check (kind in ('individual', 'organization', 'committee')),
  name text not null,
  committee_id uuid unique references public.committees (id) on delete cascade,
  employer text,
  occupation text,
  city text,
  state public.state_code,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'committee') = (committee_id is not null))
);
create trigger donors_touch before update on public.donors
  for each row execute function public.touch_updated_at();

-- Raw names merged into a donor, with the match confidence. Admin only.
create table public.donor_aliases (
  id bigint generated always as identity primary key,
  donor_id uuid not null references public.donors (id) on delete cascade,
  raw_name text not null,
  raw_employer text,
  raw_city text,
  raw_state text,
  confidence numeric(4, 3) not null check (confidence between 0 and 1),
  method text not null check (method in ('exact', 'rule', 'model', 'admin')),
  created_at timestamptz not null default now()
);
create index donor_aliases_donor_idx on public.donor_aliases (donor_id);

-- Money: three separate kinds ----------------------------------------------

-- Direct contributions (FEC Schedule A), excluding conduit earmarks.
create table public.contributions (
  id bigint generated always as identity primary key,
  cycle public.cycle not null,
  recipient_committee_id uuid not null references public.committees (id),
  recipient_person_id uuid references public.people (id),
  donor_id uuid not null references public.donors (id),
  amount public.usd not null,
  contributed_on date,
  memo text,
  filing_id text not null,
  source_txn_id text not null unique,
  as_of date not null
);
create index contributions_recipient_idx on public.contributions (recipient_person_id, cycle);
create index contributions_donor_idx on public.contributions (donor_id, cycle);

-- Contributions passed through a conduit (ActBlue, WinRed) to a recipient.
create table public.conduit_earmarks (
  id bigint generated always as identity primary key,
  cycle public.cycle not null,
  conduit_committee_id uuid not null references public.committees (id),
  recipient_committee_id uuid not null references public.committees (id),
  recipient_person_id uuid references public.people (id),
  donor_id uuid not null references public.donors (id),
  amount public.usd not null,
  contributed_on date,
  memo text,
  filing_id text not null,
  source_txn_id text not null unique,
  as_of date not null
);
create index conduit_earmarks_recipient_idx on public.conduit_earmarks (recipient_person_id, cycle);
create index conduit_earmarks_donor_idx on public.conduit_earmarks (donor_id, cycle);

-- Independent expenditures (FEC Schedule E).
create table public.outside_spending (
  id bigint generated always as identity primary key,
  cycle public.cycle not null,
  spender_committee_id uuid not null references public.committees (id),
  candidate_person_id uuid not null references public.people (id),
  race_id uuid references public.races (id),
  stance text not null check (stance in ('supports', 'opposes')),
  amount public.usd not null,
  spent_on date,
  disseminated_on date,
  purpose text,
  payee text,
  filing_id text not null,
  source_txn_id text not null unique,
  as_of date not null
);
create index outside_spending_candidate_idx on public.outside_spending (candidate_person_id, cycle);
create index outside_spending_spender_idx on public.outside_spending (spender_committee_id, cycle);

-- Rollups (written by ingest) ----------------------------------------------
-- Each kind of money has its own columns. There is no total column, by design.
-- source_filing_id is the latest filing included in the row.

create table public.recipient_cycle_totals (
  person_id uuid not null references public.people (id) on delete cascade,
  cycle public.cycle not null,
  direct_individual public.usd not null default 0,
  direct_individual_count integer not null default 0,
  direct_pac public.usd not null default 0,
  direct_pac_count integer not null default 0,
  direct_party public.usd not null default 0,
  direct_party_count integer not null default 0,
  earmarked public.usd not null default 0,
  earmarked_count integer not null default 0,
  outside_support public.usd not null default 0,
  outside_support_count integer not null default 0,
  outside_oppose public.usd not null default 0,
  outside_oppose_count integer not null default 0,
  as_of date not null,
  source_filing_id text not null,
  primary key (person_id, cycle)
);

create table public.recipient_donor_totals (
  person_id uuid not null references public.people (id) on delete cascade,
  donor_id uuid not null references public.donors (id) on delete cascade,
  cycle public.cycle not null,
  direct public.usd not null default 0,
  direct_count integer not null default 0,
  earmarked public.usd not null default 0,
  earmarked_count integer not null default 0,
  first_on date,
  last_on date,
  as_of date not null,
  source_filing_id text not null,
  primary key (person_id, donor_id, cycle)
);
create index recipient_donor_totals_donor_idx on public.recipient_donor_totals (donor_id, cycle);

create table public.recipient_spender_totals (
  person_id uuid not null references public.people (id) on delete cascade,
  committee_id uuid not null references public.committees (id) on delete cascade,
  cycle public.cycle not null,
  supports public.usd not null default 0,
  supports_count integer not null default 0,
  opposes public.usd not null default 0,
  opposes_count integer not null default 0,
  as_of date not null,
  source_filing_id text not null,
  primary key (person_id, committee_id, cycle)
);
create index recipient_spender_totals_committee_idx on public.recipient_spender_totals (committee_id, cycle);

-- Individual contributions below the name threshold, by employer.
create table public.recipient_employer_totals (
  person_id uuid not null references public.people (id) on delete cascade,
  cycle public.cycle not null,
  employer text not null,
  direct public.usd not null default 0,
  direct_count integer not null default 0,
  earmarked public.usd not null default 0,
  earmarked_count integer not null default 0,
  as_of date not null,
  source_filing_id text not null,
  primary key (person_id, cycle, employer)
);

-- Bills and votes ----------------------------------------------------------

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  jurisdiction public.jurisdiction not null,
  -- Congress number ('119') or state session ('2026', '57-2R').
  session text not null,
  bill_type text not null check (bill_type ~ '^[a-z]+$'),
  number integer not null check (number > 0),
  -- Route segment, e.g. 'hr-2' in /bills/119/hr-2.
  slug public.slug not null,
  title text not null,
  short_title text,
  introduced_on date,
  latest_action text,
  latest_action_on date,
  sponsor_person_id uuid references public.people (id),
  text_url text,
  source_url text not null,
  as_of date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (jurisdiction, session, bill_type, number),
  unique (jurisdiction, session, slug)
);
create trigger bills_touch before update on public.bills
  for each row execute function public.touch_updated_at();

create table public.bill_issues (
  bill_id uuid not null references public.bills (id) on delete cascade,
  issue_slug public.slug not null references public.issues (slug),
  primary key (bill_id, issue_slug)
);
create index bill_issues_issue_idx on public.bill_issues (issue_slug);

-- Two short lines, written by an agent and approved by a reviewer.
create table public.bill_summaries (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills (id) on delete cascade,
  bill_version text,
  does_line text not null,
  cost_line text,
  review_status public.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index bill_summaries_one_approved on public.bill_summaries (bill_id)
  where review_status = 'approved';
create trigger bill_summaries_touch before update on public.bill_summaries
  for each row execute function public.touch_updated_at();

create table public.bill_summary_sources (
  bill_summary_id uuid not null references public.bill_summaries (id) on delete cascade,
  source_id uuid not null references public.sources (id),
  snapshot_id uuid references public.source_snapshots (id),
  primary key (bill_summary_id, source_id)
);

create table public.roll_calls (
  id uuid primary key default gen_random_uuid(),
  jurisdiction public.jurisdiction not null,
  chamber text not null check (chamber in ('lower', 'upper')),
  -- Congress and session ('119-1') or state session.
  session text not null,
  roll_number integer not null check (roll_number > 0),
  voted_on date not null,
  question text,
  result text,
  bill_id uuid references public.bills (id),
  yea integer,
  nay integer,
  present integer,
  not_voting integer,
  source_url text not null,
  as_of date not null,
  unique (jurisdiction, chamber, session, roll_number)
);
create index roll_calls_bill_idx on public.roll_calls (bill_id, voted_on desc);

create table public.votes (
  roll_call_id uuid not null references public.roll_calls (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  position text not null check (position in ('yea', 'nay', 'present', 'not_voting')),
  -- Party at the time of the vote.
  party public.party_code,
  primary key (roll_call_id, person_id)
);
create index votes_person_idx on public.votes (person_id);

-- Votes cast with a majority of the official's party. Share is computed on display.
create table public.person_vote_stats (
  person_id uuid not null references public.people (id) on delete cascade,
  jurisdiction public.jurisdiction not null,
  chamber text not null check (chamber in ('lower', 'upper')),
  votes_cast integer not null check (votes_cast >= 0),
  votes_with_party integer not null check (votes_with_party between 0 and votes_cast),
  first_vote_on date,
  last_vote_on date,
  as_of date not null,
  primary key (person_id, jurisdiction, chamber)
);

-- Tags: positions with evidence --------------------------------------------

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  issue_slug public.slug not null references public.issues (slug),
  -- Who holds the position: exactly one.
  holder_committee_id uuid references public.committees (id),
  holder_donor_id uuid references public.donors (id),
  holder_person_id uuid references public.people (id),
  stance text not null check (stance in ('supports', 'opposes')),
  -- What the position is on: a bill, or a policy in the source's own words.
  bill_id uuid references public.bills (id),
  policy text,
  evidence_source_id uuid not null references public.sources (id),
  evidence_snapshot_id uuid references public.source_snapshots (id),
  evidence_excerpt text,
  evidence_locator text,
  evidence_date date,
  review_status public.review_status not null default 'pending',
  verification_status text not null default 'unverified' check (verification_status in (
    'unverified', 'confirmed', 'not_found', 'source_changed', 'source_gone'
  )),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(holder_committee_id, holder_donor_id, holder_person_id) = 1),
  check (bill_id is not null or policy is not null),
  check (review_status <> 'approved' or evidence_snapshot_id is not null)
);
create index tags_issue_idx on public.tags (issue_slug) where review_status = 'approved';
create index tags_bill_idx on public.tags (bill_id);
create index tags_committee_idx on public.tags (holder_committee_id);
create index tags_donor_idx on public.tags (holder_donor_id);
create index tags_person_idx on public.tags (holder_person_id);
-- Re-check sweep: no approved tag goes more than 30 days unchecked.
create index tags_recheck_idx on public.tags (last_verified_at nulls first) where review_status = 'approved';
create trigger tags_touch before update on public.tags
  for each row execute function public.touch_updated_at();

-- Stated reasons: an official's own reason for a vote, quoted verbatim ---------

create table public.stated_reasons (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people (id) on delete cascade,
  roll_call_id uuid references public.roll_calls (id),
  bill_id uuid references public.bills (id),
  quote text not null,
  said_on date,
  source_id uuid not null references public.sources (id),
  snapshot_id uuid references public.source_snapshots (id),
  review_status public.review_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (roll_call_id is not null or bill_id is not null),
  check (review_status <> 'approved' or snapshot_id is not null)
);
create index stated_reasons_person_idx on public.stated_reasons (person_id);
create trigger stated_reasons_touch before update on public.stated_reasons
  for each row execute function public.touch_updated_at();

-- Only primary sources count; a news report alone does not.
create function public.check_stated_reason_source() returns trigger
language plpgsql set search_path = '' as $$
declare
  source_kind text;
begin
  select kind into source_kind from public.sources where id = new.source_id;
  if source_kind not in (
    'congressional_record', 'legislative_journal', 'press_release', 'verified_account', 'video'
  ) then
    raise exception 'stated reason source must be a primary source, got %', source_kind
      using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger stated_reasons_source before insert or update of source_id on public.stated_reasons
  for each row execute function public.check_stated_reason_source();

-- Review history (append only) ---------------------------------------------

create table public.review_events (
  id bigint generated always as identity primary key,
  tag_id uuid references public.tags (id) on delete cascade,
  bill_summary_id uuid references public.bill_summaries (id) on delete cascade,
  stated_reason_id uuid references public.stated_reasons (id) on delete cascade,
  event text not null check (event in (
    'proposed', 'agent_confirmed', 'agent_not_found', 'approved', 'rejected',
    'rechecked', 'source_changed', 'edited', 'retired'
  )),
  actor_kind text not null check (actor_kind in ('public', 'agent', 'admin', 'system')),
  actor_admin_id uuid references public.admins (user_id) on delete set null,
  -- Approvals are logged by name; the name is kept if the admin is removed.
  actor_name text,
  notes text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  check (num_nonnulls(tag_id, bill_summary_id, stated_reason_id) = 1),
  check (actor_kind <> 'admin' or actor_name is not null)
);
create index review_events_tag_idx on public.review_events (tag_id, created_at);
create index review_events_summary_idx on public.review_events (bill_summary_id, created_at);
create index review_events_reason_idx on public.review_events (stated_reason_id, created_at);

-- Public suggestions (inserted by the server with the service role) -----------

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('tag', 'error', 'bad_merge')),
  page_url text,
  source_url text check (source_url ~ '^https?://'),
  message text not null check (length(message) between 1 and 4000),
  -- Optional and never public.
  contact_email text,
  status text not null default 'new' check (status in ('new', 'accepted', 'declined', 'duplicate')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.admins (user_id) on delete set null
);
create index suggestions_status_idx on public.suggestions (status, created_at);

-- Row-level security ---------------------------------------------------------

do $$
declare
  t text;
  public_read text[] := array[
    'issues', 'sources', 'source_snapshots', 'people', 'person_ids', 'terms',
    'races', 'candidacies', 'committees', 'committee_candidates', 'donors',
    'contributions', 'conduit_earmarks', 'outside_spending',
    'recipient_cycle_totals', 'recipient_donor_totals', 'recipient_spender_totals',
    'recipient_employer_totals', 'bills', 'bill_issues', 'bill_summary_sources',
    'roll_calls', 'votes', 'person_vote_stats'
  ];
  -- Admins may insert and update these; ingest writes the rest.
  admin_write text[] := array[
    'sources', 'source_snapshots', 'people', 'person_ids', 'committees', 'donors',
    'donor_aliases', 'bill_issues', 'bill_summaries', 'bill_summary_sources',
    'tags', 'stated_reasons', 'suggestions'
  ];
  -- Of those, admins may delete these. Reviewed items are retired, not deleted.
  admin_delete text[] := array[
    'person_ids', 'donor_aliases', 'bill_issues', 'bill_summary_sources'
  ];
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  revoke all on all tables in schema public from anon, authenticated;

  foreach t in array public_read loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format(
      'create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;

  foreach t in array admin_write loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format(
      'create policy "admin insert" on public.%I for insert to authenticated with check ((select public.is_admin()))', t);
    execute format(
      'create policy "admin update" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;

  foreach t in array admin_delete loop
    execute format('grant delete on public.%I to authenticated', t);
    execute format(
      'create policy "admin delete" on public.%I for delete to authenticated using ((select public.is_admin()))', t);
  end loop;
end
$$;

grant usage on all sequences in schema public to authenticated;

-- Reviewed items: the public sees approved and retired ones; admins see all.
grant select on public.tags, public.bill_summaries, public.stated_reasons to anon;
create policy "read reviewed" on public.tags for select to anon, authenticated
  using (review_status in ('approved', 'retired') or (select public.is_admin()));
create policy "read reviewed" on public.bill_summaries for select to anon, authenticated
  using (review_status in ('approved', 'retired') or (select public.is_admin()));
create policy "read reviewed" on public.stated_reasons for select to anon, authenticated
  using (review_status in ('approved', 'retired') or (select public.is_admin()));

-- History is public for items the public can see.
grant select on public.review_events to anon, authenticated;
grant insert on public.review_events to authenticated;
create policy "read history" on public.review_events for select to anon, authenticated using (
  (select public.is_admin())
  or exists (select 1 from public.tags x where x.id = review_events.tag_id)
  or exists (select 1 from public.bill_summaries x where x.id = review_events.bill_summary_id)
  or exists (select 1 from public.stated_reasons x where x.id = review_events.stated_reason_id)
);
create policy "admin append" on public.review_events for insert to authenticated with check (
  (select public.is_admin()) and actor_kind = 'admin' and actor_admin_id = (select auth.uid())
);

-- Admin-only reads.
create policy "admin read" on public.donor_aliases for select to authenticated
  using ((select public.is_admin()));
create policy "admin read" on public.suggestions for select to authenticated
  using ((select public.is_admin()));
grant select on public.admins to authenticated;
create policy "admin read" on public.admins for select to authenticated
  using ((select public.is_admin()));
grant select on public.ingest_runs to authenticated;
create policy "admin read" on public.ingest_runs for select to authenticated
  using ((select public.is_admin()));

-- Freshness for the Coverage page: finished runs only, without error text.
grant select (source, status, finished_at, data_as_of) on public.ingest_runs to anon;
create policy "public read finished" on public.ingest_runs for select to anon
  using (status = 'succeeded');
