-- Search and place lookup (docs/PLAN.md, Path to launch step 8).
--
-- * public.search_all: the header search and the home page. One call returns
--   grouped results: people, donors, committees and bills.
-- * public.zcta_districts: ZIP Code Tabulation Areas to congressional districts,
--   from the Census Bureau's relationship files (ingest/jobs/census-zcta-districts.ts).
-- * public.district_plan_changes: states that drew new congressional districts
--   for a Congress, so a district from one map is never used for another.
-- * public.lookup_zip and public.lookup_seats: the officials and races for a
--   ZIP code, or for the districts the Census Geocoder found for an address
--   (server/api/place.get.ts).
--
-- Individual donors are left out of search: the Donors group lists
-- organizations, and committees have their own group.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
grant usage on schema extensions to anon, authenticated;

-- Indexes for name matching ---------------------------------------------------

create index people_name_trgm_idx on public.people
  using gin (lower(full_name) extensions.gin_trgm_ops);
create index committees_name_trgm_idx on public.committees
  using gin (lower(name) extensions.gin_trgm_ops);
create index donors_org_name_trgm_idx on public.donors
  using gin (lower(name) extensions.gin_trgm_ops) where kind = 'organization';
create index bills_title_trgm_idx on public.bills
  using gin (lower(coalesce(short_title, title)) extensions.gin_trgm_ops);
create index bills_code_idx on public.bills (bill_type, number);

-- Helpers ---------------------------------------------------------------------

-- The Congress in session on a date. Each one starts on January 3 of an odd year.
create function public.congress_on(p_on date) returns smallint
language sql immutable set search_path = '' as $$
  select ((extract(year from p_on)::int
    - case when extract(year from p_on)::int % 2 = 1 and p_on < make_date(extract(year from p_on)::int, 1, 3) then 1 else 0 end
    - 1789) / 2 + 1)::smallint
$$;

-- The two-year cycle a date falls in, named by its even year.
create function public.cycle_on(p_on date) returns smallint
language sql immutable set search_path = '' as $$
  select (extract(year from p_on)::int + extract(year from p_on)::int % 2)::smallint
$$;

-- Escapes LIKE wildcards so a query is matched as typed.
create function public.like_escape(p text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_')
$$;

-- How closely a name matches a query: 0 exact, 1 starts with it, 2 a word
-- starts with it, 3 anything else. Lower sorts first.
create function public.match_rank(p_name text, p_q text) returns int
language sql immutable set search_path = '' as $$
  select case
    when p_name = p_q then 0
    when p_name like public.like_escape(p_q) || '%' then 1
    when p_name like '% ' || public.like_escape(p_q) || '%' then 2
    else 3
  end
$$;

-- Search ----------------------------------------------------------------------

-- p_q          what the reader typed
-- p_bill_type  a bill type parsed from the query, e.g. 'hr' for "H.R. 2"
-- p_bill_number
-- p_id         an outside ID typed as is: FEC committee or candidate ID, Bioguide ID
-- p_limit      results per group
--
-- Returns {"people": [...], "donors": [...], "committees": [...], "bills": [...]}.
create function public.search_all(
  p_q text,
  p_bill_type text default null,
  p_bill_number integer default null,
  p_id text default null,
  p_limit integer default 5,
  p_on date default current_date
) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '\s+', ' ', 'g')));
  pat text;
  lim integer := least(greatest(coalesce(p_limit, 5), 1), 25);
  trigrams boolean;
  result jsonb;
begin
  if length(q) < 2 and p_id is null and p_bill_number is null then
    return jsonb_build_object('people', '[]'::jsonb, 'donors', '[]'::jsonb, 'committees', '[]'::jsonb, 'bills', '[]'::jsonb);
  end if;
  pat := '%' || public.like_escape(q) || '%';
  -- Two letters are too short for trigram matching; those match name starts only.
  trigrams := length(q) >= 3;

  with person_hits as (
    select p.id, p.slug, p.full_name, p.photo_path,
      case when x.person_id is not null then -1 else public.match_rank(lower(p.full_name), q) end as rank,
      extensions.word_similarity(q, lower(p.full_name)) as sim
    from public.people p
    left join public.person_ids x on x.person_id = p.id and p_id is not null and x.value = upper(p_id)
    where x.person_id is not null
      or (trigrams and (lower(p.full_name) like pat or q operator(extensions.<%) lower(p.full_name)))
      or (not trigrams and (lower(p.full_name) like public.like_escape(q) || '%'
        or lower(p.full_name) like '% ' || public.like_escape(q) || '%'))
  ),
  people as (
    select h.*, t.chamber, t.state, t.district, t.party, t.jurisdiction,
      case when t.current then 'office' when c.race_id is not null then 'candidate' else 'former' end as status,
      c.jurisdiction as race_jurisdiction, c.chamber as race_chamber, c.state as race_state, c.district as race_district,
      c.year as race_year, c.party as race_party
    from person_hits h
    left join lateral (
      select t.chamber, t.state, t.district, t.party, t.jurisdiction,
        (t.start_date <= p_on and (t.end_date is null or t.end_date > p_on)) as current
      from public.terms t
      where t.person_id = h.id
      order by (t.start_date <= p_on and (t.end_date is null or t.end_date > p_on)) desc, t.start_date desc
      limit 1
    ) t on true
    left join lateral (
      select r.id as race_id, r.jurisdiction, r.chamber, r.state, r.district, r.year, cd.party
      from public.candidacies cd join public.races r on r.id = cd.race_id
      where cd.person_id = h.id and r.year >= public.cycle_on(p_on) and cd.withdrew_on is null
      order by r.year, r.election_date nulls last
      limit 1
    ) c on not coalesce(t.current, false)
    order by h.rank, (t.current is true) desc, h.sim desc, h.full_name
    limit lim
  ),
  donors as (
    select d.slug, d.name, d.kind, d.city, d.state,
      public.match_rank(lower(d.name), q) as rank,
      extensions.word_similarity(q, lower(d.name)) as sim
    from public.donors d
    where d.kind = 'organization' and trigrams
      and (lower(d.name) like pat or q operator(extensions.<%) lower(d.name))
    order by rank, sim desc, d.name
    limit lim
  ),
  committees as (
    select c.slug, coalesce(d.slug, c.slug) as page_slug, c.name, c.fec_id, c.committee_type, c.designation,
      c.party, c.state, c.jurisdiction,
      case when p_id is not null and c.fec_id = upper(p_id) then -1 else public.match_rank(lower(c.name), q) end as rank,
      extensions.word_similarity(q, lower(c.name)) as sim
    from public.committees c
    left join public.donors d on d.committee_id = c.id
    where (p_id is not null and c.fec_id = upper(p_id))
      or (trigrams and (lower(c.name) like pat or q operator(extensions.<%) lower(c.name)))
      or (not trigrams and lower(c.name) like public.like_escape(q) || '%')
    order by rank, sim desc, c.name
    limit lim
  ),
  bills as (
    select b.slug, b.jurisdiction, b.session, b.bill_type, b.number, b.title, b.short_title,
      b.latest_action_on, b.introduced_on,
      case when b.bill_type = p_bill_type and b.number = p_bill_number then -1
        else public.match_rank(lower(coalesce(b.short_title, b.title)), q) end as rank,
      extensions.word_similarity(q, lower(coalesce(b.short_title, b.title))) as sim
    from public.bills b
    where (p_bill_number is not null and b.bill_type = p_bill_type and b.number = p_bill_number)
      or (trigrams and (lower(coalesce(b.short_title, b.title)) like pat
        or q operator(extensions.<%) lower(coalesce(b.short_title, b.title))))
    -- A bill number matches in every Congress; the newest comes first.
    order by rank, (b.jurisdiction = 'us') desc, b.introduced_on desc nulls last, sim desc
    limit lim
  )
  select jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', full_name, 'photo_path', photo_path, 'status', status,
        'party', coalesce(party, race_party),
        'jurisdiction', case when status = 'candidate' then race_jurisdiction else jurisdiction end,
        'chamber', case when status = 'candidate' then race_chamber else chamber end,
        'state', case when status = 'candidate' then race_state else state end,
        'district', case when status = 'candidate' then race_district else district end,
        'race_year', race_year
      ) order by rank, (status = 'office') desc, sim desc, full_name) from people), '[]'::jsonb),
    'donors', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', name, 'kind', kind, 'city', city, 'state', state
      ) order by rank, sim desc, name) from donors), '[]'::jsonb),
    'committees', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', page_slug, 'name', name, 'fec_id', fec_id, 'committee_type', committee_type,
        'designation', designation, 'party', party, 'state', state, 'jurisdiction', jurisdiction
      ) order by rank, sim desc, name) from committees), '[]'::jsonb),
    'bills', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'jurisdiction', jurisdiction, 'session', session, 'bill_type', bill_type,
        'number', number, 'title', coalesce(short_title, title), 'introduced_on', introduced_on
      ) order by rank, (jurisdiction = 'us') desc, introduced_on desc nulls last, sim desc) from bills), '[]'::jsonb)
  ) into result;

  return result;
end
$$;

comment on function public.search_all is
  'Header and home page search: people, organization donors, committees and bills, grouped. Individual donors are not searched.';

-- Places ----------------------------------------------------------------------

-- A ZCTA's share of land in each congressional district. A ZCTA that crosses a
-- district line has a row per district.
create table public.zcta_districts (
  congress smallint not null check (congress between 100 and 200),
  zcta text not null check (zcta ~ '^[0-9]{5}$'),
  state public.state_code not null,
  -- '07', or 'at-large' (as in public.terms and public.races).
  district text not null check (district ~ '^([0-9]{2}|at-large)$'),
  land_share numeric(5, 4) not null check (land_share > 0 and land_share <= 1),
  as_of date not null,
  source_url text not null,
  primary key (congress, zcta, state, district)
);
create index zcta_districts_zcta_idx on public.zcta_districts (zcta, congress);

comment on table public.zcta_districts is
  'ZIP Code Tabulation Areas to congressional districts, with each district''s share of the ZCTA''s land, from the Census Bureau relationship files.';

-- States that drew new congressional districts for a Congress. In every other
-- state the previous Congress's districts carry over, so a ZIP or an address
-- matched on one map can be used for the next. Update this table when a state
-- redraws (the Census Bureau lists them on its Congressional Districts page).
create table public.district_plan_changes (
  congress smallint not null check (congress between 100 and 200),
  state public.state_code not null,
  source_url text not null,
  primary key (congress, state)
);

comment on table public.district_plan_changes is
  'States with new congressional district maps for a Congress; elsewhere the previous map carries over.';

insert into public.district_plan_changes (congress, state, source_url)
select 120, s, 'https://www.census.gov/programs-surveys/decennial-census/about/rdo/congressional-districts.120th_Congress.html'
from unnest(array['al', 'ca', 'fl', 'la', 'nc', 'oh', 'tn', 'tx', 'ut']) as s;

alter table public.zcta_districts enable row level security;
alter table public.district_plan_changes enable row level security;
grant select on public.zcta_districts, public.district_plan_changes to anon, authenticated;
create policy "public read" on public.zcta_districts for select to anon, authenticated using (true);
create policy "public read" on public.district_plan_changes for select to anon, authenticated using (true);

-- Seats for one Congress from seats found on any map: the seats found for that
-- Congress, or else, for a state that did not redraw, the seats found for the
-- Congress before or after it.
-- p_seats: [{"congress": 119, "state": "az", "district": "07"}, ...]
create function public.seats_for_congress(p_seats jsonb, p_congress smallint)
returns table (state text, district text)
language sql stable set search_path = '' as $$
  with s as (
    select (x ->> 'congress')::smallint as congress, lower(x ->> 'state') as state, x ->> 'district' as district
    from jsonb_array_elements(coalesce(p_seats, '[]'::jsonb)) as x
  ),
  usable as (
    select s.state, s.district,
      case when s.congress = p_congress then 0 else 1 end as distance
    from s
    where s.congress = p_congress
      or (s.congress = p_congress - 1 and not exists (
        select 1 from public.district_plan_changes c where c.congress = p_congress and c.state = s.state))
      or (s.congress = p_congress + 1 and not exists (
        select 1 from public.district_plan_changes c where c.congress = p_congress + 1 and c.state = s.state))
  ),
  best as (
    select u.state, min(u.distance) as distance from usable u group by u.state
  )
  select distinct u.state, u.district
  from usable u join best b on b.state = u.state and b.distance = u.distance
$$;

-- Seats are passed as {"seats": [...]} so the call works through PostgREST and
-- through node-postgres alike (node-postgres sends a bare array as a Postgres array).
create function public.seat_list(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(p) = 'object' then p -> 'seats' else p end, '[]'::jsonb)
$$;

-- Officials in office now and this cycle's races for a set of seats.
-- p_seats: {"seats": [{"congress": 119, "state": "az", "district": "07"}, ...]}
-- Returns {
--   "congress": 119, "cycle": 2026, "race_congress": 120,
--   "districts": [{"state", "district"}],           seats for the Congress in session
--   "officials": [{slug, name, party, chamber, state, district, photo_path, start_date}],
--   "races": [{state, office_slug, year, election_type, chamber, district, candidates}],
--   "unmapped_states": ["tx"]                       states whose districts for the races are unknown
-- }
create function public.lookup_seats(p_seats jsonb, p_on date default current_date)
returns jsonb
language sql stable set search_path = '' as $$
  with params as (
    select public.congress_on(p_on) as congress, public.cycle_on(p_on) as cycle,
      ((public.cycle_on(p_on) - 1788) / 2 + 1)::smallint as race_congress
  ),
  now_seats as (
    select s.* from params, public.seats_for_congress(public.seat_list(p_seats), params.congress) s
  ),
  race_seats as (
    select s.* from params, public.seats_for_congress(public.seat_list(p_seats), params.race_congress) s
  ),
  states as (
    select distinct lower(x ->> 'state') as state from jsonb_array_elements(public.seat_list(p_seats)) x
  ),
  officials as (
    select distinct on (p.id) p.slug, p.full_name, p.photo_path, t.chamber, t.state, t.district, t.party, t.start_date
    from public.terms t
    join public.people p on p.id = t.person_id
    where t.jurisdiction = 'us'
      and t.start_date <= p_on and (t.end_date is null or t.end_date > p_on)
      and ((t.chamber = 'upper' and t.state in (select state from states))
        or (t.chamber = 'lower' and (t.state, t.district) in (select state, district from now_seats)))
    order by p.id, t.start_date desc
  ),
  races as (
    select r.state, r.office_slug, r.year, r.election_type, r.chamber, r.district, r.election_date,
      (select count(*) from public.candidacies cd where cd.race_id = r.id and cd.withdrew_on is null) as candidates
    from public.races r, params
    where r.jurisdiction = 'us' and r.year = params.cycle
      and ((r.chamber = 'upper' and r.state in (select state from states))
        or (r.chamber = 'lower' and (r.state, r.district) in (select state, district from race_seats)))
  )
  select jsonb_build_object(
    'congress', params.congress,
    'cycle', params.cycle,
    'race_congress', params.race_congress,
    'districts', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'district', district)
      order by state, district) from now_seats), '[]'::jsonb),
    'officials', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', slug, 'name', full_name, 'photo_path', photo_path, 'party', party,
        'chamber', chamber, 'state', state, 'district', district, 'start_date', start_date
      ) order by state, (chamber = 'upper') desc, district, full_name) from officials), '[]'::jsonb),
    'races', coalesce((select jsonb_agg(jsonb_build_object(
        'state', state, 'office_slug', office_slug, 'year', year, 'election_type', election_type,
        'chamber', chamber, 'district', district, 'election_date', election_date, 'candidates', candidates
      ) order by state, (chamber = 'upper') desc, district, election_date nulls last, office_slug) from races), '[]'::jsonb),
    'unmapped_states', coalesce((select jsonb_agg(st.state order by st.state) from states st
      where not exists (select 1 from race_seats rs where rs.state = st.state)
        and exists (select 1 from now_seats ns where ns.state = st.state)), '[]'::jsonb)
  )
  from params
$$;

-- lookup_seats for a 5-digit ZIP code, through public.zcta_districts. A ZIP
-- code that is not a ZCTA (a PO box or a single building) returns no districts.
-- Adds "zcta_districts": each district's share of the ZCTA's land, with the
-- data date and source of the newest map used.
create function public.lookup_zip(p_zip text, p_on date default current_date)
returns jsonb
language sql stable set search_path = '' as $$
  with z as (
    select z.congress, z.state, z.district, z.land_share, z.as_of, z.source_url
    from public.zcta_districts z
    where z.zcta = substring(btrim(p_zip) from '^([0-9]{5})')
      and z.congress between public.congress_on(p_on) - 1 and public.congress_on(p_on) + 2
  ),
  shown as (
    -- Shares for the Congress in session, or the nearest map loaded.
    select * from z
    where z.congress = (select z2.congress from z z2
      order by abs(z2.congress - public.congress_on(p_on)), z2.congress desc limit 1)
  )
  select public.lookup_seats(
    jsonb_build_object('seats', coalesce((select jsonb_agg(jsonb_build_object(
      'congress', congress, 'state', state, 'district', district)) from z), '[]'::jsonb)),
    p_on
  ) || jsonb_build_object(
    'zcta_districts', coalesce((select jsonb_agg(jsonb_build_object(
        'congress', congress, 'state', state, 'district', district, 'land_share', land_share
      ) order by land_share desc, state, district) from shown), '[]'::jsonb),
    'as_of', (select max(as_of) from shown),
    'source_url', (select min(source_url) from shown)
  )
$$;

grant execute on function public.search_all(text, text, integer, text, integer, date) to anon, authenticated;
grant execute on function public.lookup_seats(jsonb, date) to anon, authenticated;
grant execute on function public.lookup_zip(text, date) to anon, authenticated;
grant execute on function public.seats_for_congress(jsonb, smallint) to anon, authenticated;
grant execute on function public.seat_list(jsonb) to anon, authenticated;

insert into public.ingest_expectations (source, max_run_age_hours, max_data_age_days, note) values
  ('census-zcta-districts', 36, null,
   'Census Bureau ZCTA to congressional district relationship files; they change only when districts are redrawn.');
