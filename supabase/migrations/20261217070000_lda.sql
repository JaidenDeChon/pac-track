-- Federal lobbying disclosures under the Lobbying Disclosure Act (LDA), from the
-- LDA API (lda.gov/api/v1; lda.senate.gov redirects there since mid-2026).
--
-- * Lobbying amounts (LD-2 income and expenses) and LD-203 contribution items
--   are their own kinds of money. They live in their own tables and are never
--   added to FEC direct contributions, conduit earmarks or outside spending,
--   nor to each other.
-- * Every amount carries as_of (the date the filing was posted) and the LDA
--   filing UUID it came from.
-- * Amendments are separate filings with their own UUIDs. Show the latest
--   filing for a registrant, client and period; never add an amendment to the
--   filing it amends.
-- * Matching LDA clients, lobbyists and honorees to donors, committees and
--   people is a later step (entity resolution); the nullable *_id columns
--   pointing at those tables are left for it.

-- Lookups ------------------------------------------------------------------

-- General issue area codes, e.g. TAX 'Taxation/Internal Revenue Code'.
create table public.lda_issue_codes (
  code text primary key check (code ~ '^[A-Z]{3}$'),
  name text not null
);

-- House, Senate and executive branch entities named as lobbied.
create table public.lda_government_entities (
  id integer primary key,
  name text not null
);

-- Registrants, clients, lobbyists ---------------------------------------------

-- Lobbying firms and organizations that lobby for themselves.
create table public.lda_registrants (
  id integer primary key,
  house_registrant_id integer,
  name text not null,
  description text,
  city text,
  state text,
  country text,
  -- Posted date and UUID of the filing these details were last taken from.
  as_of date not null,
  source_filing_uuid uuid not null,
  -- Entity resolution, later.
  committee_id uuid references public.committees (id) on delete set null,
  donor_id uuid references public.donors (id) on delete set null
);
create index lda_registrants_name_idx on public.lda_registrants (name);

-- Clients on whose behalf a registrant lobbies. `id` is the LDA's own key;
-- client_number is the registrant's numbering of its clients.
create table public.lda_clients (
  id integer primary key,
  registrant_id integer not null references public.lda_registrants (id),
  client_number integer,
  name text not null,
  general_description text,
  state text,
  country text,
  ppb_state text,
  ppb_country text,
  is_government_entity boolean,
  effective_date date,
  as_of date not null,
  source_filing_uuid uuid not null,
  -- Entity resolution, later.
  committee_id uuid references public.committees (id) on delete set null,
  donor_id uuid references public.donors (id) on delete set null
);
create index lda_clients_registrant_idx on public.lda_clients (registrant_id);
create index lda_clients_name_idx on public.lda_clients (name);

-- Individual lobbyists, as listed by a registrant.
create table public.lda_lobbyists (
  id integer primary key,
  registrant_id integer references public.lda_registrants (id),
  prefix text,
  first_name text,
  nickname text,
  middle_name text,
  last_name text,
  suffix text,
  as_of date not null,
  source_filing_uuid uuid not null,
  -- A lobbyist who is a former member of Congress, later.
  person_id uuid references public.people (id) on delete set null
);
create index lda_lobbyists_registrant_idx on public.lda_lobbyists (registrant_id);

-- LD-1 registrations and LD-2 quarterly reports ------------------------------

create table public.lda_filings (
  filing_uuid uuid primary key,
  -- e.g. RR (registration), Q1..Q4, 1A..4A (amendments), 1T..4T (terminations).
  filing_type text not null check (filing_type ~ '^[0-9A-Z]{1,4}$'),
  filing_type_display text,
  filing_year smallint not null check (filing_year between 1999 and 2100),
  -- e.g. first_quarter, mid_year; null on some registrations.
  filing_period text check (filing_period ~ '^[a-z_]+$'),
  filing_period_display text,
  registrant_id integer not null references public.lda_registrants (id),
  client_id integer not null references public.lda_clients (id),
  -- As reported: income (lobbying firms) or expenses (organizations lobbying
  -- for themselves). Null when the filer reported neither, e.g. under $5,000.
  income public.usd,
  expenses public.usd,
  expenses_method text,
  posted_by_name text,
  posted_at timestamptz not null,
  termination_date date,
  document_url text check (document_url ~ '^https?://'),
  -- Date the filing was posted.
  as_of date not null
);
comment on table public.lda_filings is
  'LD-1 and LD-2 filings. income and expenses are as reported in this filing (filing_uuid, as_of); they are a separate kind from contributions and outside spending and are never summed with them.';
create index lda_filings_registrant_idx on public.lda_filings (registrant_id, filing_year, filing_period);
create index lda_filings_client_idx on public.lda_filings (client_id, filing_year, filing_period);
create index lda_filings_posted_idx on public.lda_filings (posted_at desc);

-- One row per lobbying activity (issue area) in a filing.
create table public.lda_activities (
  id bigint generated always as identity primary key,
  filing_uuid uuid not null references public.lda_filings (filing_uuid) on delete cascade,
  -- Order within the filing, from 1.
  position smallint not null check (position > 0),
  issue_code text references public.lda_issue_codes (code),
  -- Specific lobbying issues, in the filer's words.
  description text,
  foreign_entity_issues text,
  unique (filing_uuid, position)
);
create index lda_activities_issue_idx on public.lda_activities (issue_code);

create table public.lda_activity_government_entities (
  activity_id bigint not null references public.lda_activities (id) on delete cascade,
  entity_id integer not null references public.lda_government_entities (id),
  primary key (activity_id, entity_id)
);
create index lda_activity_government_entities_entity_idx on public.lda_activity_government_entities (entity_id);

create table public.lda_activity_lobbyists (
  activity_id bigint not null references public.lda_activities (id) on delete cascade,
  lobbyist_id integer not null references public.lda_lobbyists (id),
  -- Covered executive or legislative branch positions held, as disclosed.
  covered_position text,
  is_new boolean,
  primary key (activity_id, lobbyist_id)
);
create index lda_activity_lobbyists_lobbyist_idx on public.lda_activity_lobbyists (lobbyist_id);

-- LD-203 contribution reports ----------------------------------------------

create table public.lda_contribution_reports (
  filing_uuid uuid primary key,
  -- e.g. MM (mid-year), YY (year-end), and their amendments.
  filing_type text not null check (filing_type ~ '^[0-9A-Z]{1,4}$'),
  filing_type_display text,
  filing_year smallint not null check (filing_year between 1999 and 2100),
  filing_period text check (filing_period ~ '^[a-z_]+$'),
  filing_period_display text,
  filer_type text not null check (filer_type in ('lobbyist', 'organization')),
  registrant_id integer not null references public.lda_registrants (id),
  -- Set when a lobbyist files for themself.
  lobbyist_id integer references public.lda_lobbyists (id),
  no_contributions boolean not null default false,
  -- PACs the filer named as established or controlled by it.
  pacs text[] not null default '{}',
  posted_at timestamptz not null,
  document_url text check (document_url ~ '^https?://'),
  as_of date not null,
  check ((filer_type = 'lobbyist') = (lobbyist_id is not null))
);
create index lda_contribution_reports_registrant_idx on public.lda_contribution_reports (registrant_id, filing_year);
create index lda_contribution_reports_lobbyist_idx on public.lda_contribution_reports (lobbyist_id, filing_year);

-- One row per contribution item listed on an LD-203 report.
create table public.lda_contribution_items (
  id bigint generated always as identity primary key,
  filing_uuid uuid not null references public.lda_contribution_reports (filing_uuid) on delete cascade,
  position smallint not null check (position > 0),
  -- feca (FECA contribution), he (honorary expenses), me (meeting expenses),
  -- ple (presidential library), pic (presidential inaugural committee).
  contribution_type text not null check (contribution_type ~ '^[a-z]+$'),
  contribution_type_display text,
  contributor_name text,
  payee_name text,
  honoree_name text,
  amount public.usd not null,
  contributed_on date,
  as_of date not null,
  -- Entity resolution, later.
  payee_committee_id uuid references public.committees (id) on delete set null,
  honoree_person_id uuid references public.people (id) on delete set null,
  unique (filing_uuid, position)
);
comment on table public.lda_contribution_items is
  'LD-203 items as reported (filing_uuid, as_of). A separate kind from FEC contributions; never summed with them or with lobbying income and expenses.';
create index lda_contribution_items_honoree_idx on public.lda_contribution_items (honoree_person_id);
create index lda_contribution_items_payee_idx on public.lda_contribution_items (payee_committee_id);

-- Row-level security: public read, ingest writes with the service role --------

do $$
declare
  t text;
  public_read text[] := array[
    'lda_issue_codes', 'lda_government_entities', 'lda_registrants', 'lda_clients',
    'lda_lobbyists', 'lda_filings', 'lda_activities', 'lda_activity_government_entities',
    'lda_activity_lobbyists', 'lda_contribution_reports', 'lda_contribution_items'
  ];
begin
  foreach t in array public_read loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format(
      'create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end
$$;
