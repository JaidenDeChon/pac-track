-- The donors directory, computed once per load instead of on every page view.
--
-- public.donor_directory added up every committee gift of the period on each call:
-- about 590,000 rows of recipient_donor_totals for 2026, a scan of all 272,000
-- donors to find the 4,750 committees, and an aggregate that spilled to disk.
-- Warm, that took about 0.8 s; with the pages out of cache it passed the 3 s
-- limit Supabase sets for the anon role, and /donors failed to load.
--
-- public.donor_directory_rows holds one row per committee and period (each cycle
-- on file, and 'career' for all of them), with the same figures, data dates and
-- filings the function returned. The nightly ingest refreshes it after the jobs
-- that feed it (ingest/lib/derived.ts), and donor_directory now filters, sorts and
-- pages those rows. Each kind of money stays its own column; none are added together.

create materialized view public.donor_directory_rows as
with
periods as (
  select c.cycle::text as period, c.cycle
  from (
    select distinct t.cycle from public.recipient_donor_totals t where t.jurisdiction = 'us'
    union select distinct t.cycle from public.recipient_spender_totals t where t.jurisdiction = 'us'
  ) c
  union all select 'career', null::smallint
),
gifts as (
  select p.period, p.cycle, d.id as donor_id, d.committee_id, t.person_id,
    sum(t.direct) as direct, sum(t.direct_count) as direct_count, max(t.as_of) as as_of
  from periods p
  join public.recipient_donor_totals t on (p.cycle is null or t.cycle = p.cycle) and t.jurisdiction = 'us'
  join public.donors d on d.id = t.donor_id and d.kind = 'committee'
  -- A campaign's transfers to its own candidate are not gifts to another candidate.
  where not exists (select 1 from public.committee_candidates cc
    where cc.committee_id = d.committee_id and cc.person_id = t.person_id)
  group by p.period, p.cycle, d.id, d.committee_id, t.person_id
),
-- Recipient party for the split: the race the person ran in during the period, else their newest term.
-- Materialized so each party is looked up once per person and period, not once per gift.
parties as materialized (
  select g.period, g.person_id, coalesce(
    (select c.party from public.candidacies c join public.races r on r.id = c.race_id
      where c.person_id = g.person_id and (g.cycle is null or r.year = g.cycle)
      order by r.year desc, r.election_type = 'general' desc limit 1),
    (select t.party from public.terms t where t.person_id = g.person_id order by t.start_date desc limit 1)
  ) as party
  from (select distinct period, cycle, person_id from gifts) g
),
giving as (
  select g.period, g.committee_id, g.donor_id,
    sum(g.direct) as direct, sum(g.direct_count) as direct_count,
    count(*) filter (where g.direct > 0) as recipients,
    sum(g.direct) filter (where g.direct > 0 and p.party in ('DEM', 'DFL')) as to_dem,
    sum(g.direct) filter (where g.direct > 0 and p.party = 'REP') as to_rep,
    sum(g.direct) filter (where g.direct > 0 and (p.party is null or p.party not in ('DEM', 'DFL', 'REP'))) as to_other,
    max(g.as_of) as as_of
  from gifts g join parties p on p.period = g.period and p.person_id = g.person_id
  group by g.period, g.committee_id, g.donor_id
),
spending as (
  select p.period, t.committee_id,
    sum(t.supports) as supports, sum(t.supports_count) as supports_count,
    sum(t.opposes) as opposes, sum(t.opposes_count) as opposes_count,
    max(t.as_of) as as_of
  from periods p
  join public.recipient_spender_totals t on (p.cycle is null or t.cycle = p.cycle) and t.jurisdiction = 'us'
  group by p.period, t.committee_id
),
rows as (
  select coalesce(g.period, s.period) as period, c.id as committee_id, g.donor_id,
    c.slug, c.name, c.fec_id, c.committee_type, c.designation, c.connected_org, c.state, c.party,
    public.donor_committee_kind(c.committee_type, c.designation, c.filer_type) as kind,
    coalesce(g.direct, 0) as direct, coalesce(g.direct_count, 0) as direct_count, coalesce(g.recipients, 0) as recipients,
    coalesce(g.to_dem, 0) as to_dem, coalesce(g.to_rep, 0) as to_rep, coalesce(g.to_other, 0) as to_other,
    g.as_of as direct_as_of,
    coalesce(s.supports, 0) as supports, coalesce(s.supports_count, 0) as supports_count,
    coalesce(s.opposes, 0) as opposes, coalesce(s.opposes_count, 0) as opposes_count,
    s.as_of as outside_as_of
  from giving g
  full join spending s on s.period = g.period and s.committee_id = g.committee_id
  join public.committees c on c.id = coalesce(g.committee_id, s.committee_id)
  where coalesce(g.direct, 0) <> 0 or coalesce(s.supports, 0) <> 0 or coalesce(s.opposes, 0) <> 0
)
-- Filing behind each figure: the newest filing of the newest cycle in the period
-- that has that kind of money.
select r.*,
  (select t.source_filing_id from public.recipient_donor_totals t
    where t.donor_id = r.donor_id and t.jurisdiction = 'us' and t.direct <> 0
      and (r.period = 'career' or t.cycle::text = r.period)
      and not exists (select 1 from public.committee_candidates cc
        where cc.committee_id = r.committee_id and cc.person_id = t.person_id)
    order by t.cycle desc, t.as_of desc, length(t.source_filing_id) desc, t.source_filing_id desc limit 1) as direct_filing_id,
  (select t.source_filing_id from public.recipient_spender_totals t
    where t.committee_id = r.committee_id and t.jurisdiction = 'us'
      and (r.period = 'career' or t.cycle::text = r.period)
    order by t.cycle desc, t.as_of desc, length(t.source_filing_id) desc, t.source_filing_id desc limit 1) as outside_filing_id
from rows r;

-- One row per committee and period; REFRESH ... CONCURRENTLY needs this index.
create unique index donor_directory_rows_period_committee_idx on public.donor_directory_rows (period, committee_id);

comment on materialized view public.donor_directory_rows is
  'One row per committee and period (a cycle, or ''career''): direct gifts to other candidates with the party split, outside spending for and against, each with its data date and filing. Refreshed by the ingest (public.refresh_donor_directory). Read through public.donor_directory.';

-- Rebuilds the directory rows from the totals; the ingest calls it after the jobs that feed them.
create function public.refresh_donor_directory()
returns void
language sql security invoker set search_path = '' as $$
  refresh materialized view concurrently public.donor_directory_rows;
$$;

comment on function public.refresh_donor_directory() is
  'Rebuilds public.donor_directory_rows without blocking readers. Called by the ingest after the jobs that load committees, people, races, gifts and outside spending.';

create or replace function public.donor_directory(
  p_cycle smallint default null,
  p_kind text default null,
  p_state text default null,
  p_query text default null,
  p_sort text default 'direct',
  p_dir text default 'desc',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with
  rows as (
    select * from public.donor_directory_rows r
    where r.period = coalesce(p_cycle::text, 'career')
  ),
  filtered as (
    select * from rows r
    where (p_kind is null or r.kind = p_kind)
      and (p_state is null or r.state = lower(p_state))
      and (p_query is null or length(trim(p_query)) = 0
        or r.name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
        or r.fec_id = upper(trim(p_query)))
  ),
  ordered as (
    select f.*, row_number() over (order by
      case when p_sort = 'name' and p_dir = 'asc' then f.name end asc,
      case when p_sort = 'name' and p_dir <> 'asc' then f.name end desc,
      case when p_dir = 'asc' then case p_sort
        when 'supports' then f.supports when 'opposes' then f.opposes when 'recipients' then f.recipients
        when 'name' then null else f.direct end end asc,
      case when p_dir <> 'asc' then case p_sort
        when 'supports' then f.supports when 'opposes' then f.opposes when 'recipients' then f.recipients
        when 'name' then null else f.direct end end desc,
      f.name, f.slug) as n
    from filtered f
  ),
  page as (
    select o.* from ordered o
    where o.n > greatest(p_offset, 0) and o.n <= greatest(p_offset, 0) + least(greatest(p_limit, 1), 200)
  )
  select jsonb_build_object(
    'cycle', p_cycle,
    'total', (select count(*) from filtered),
    'as_of', (select max(greatest(direct_as_of, outside_as_of)) from filtered),
    'kinds', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) as n from rows group by kind) k), '{}'),
    'rows', coalesce((select jsonb_agg(to_jsonb(o) - 'n' - 'period' - 'committee_id' - 'donor_id' order by o.n) from page o), '[]')
  )
$$;

comment on function public.donor_directory(smallint, text, text, text, text, text, integer, integer) is
  'Committees that gave to candidates or spent on races in a cycle (or career): filter by kind, state and name, sort, page. Reads public.donor_directory_rows, which the ingest refreshes.';

revoke all on public.donor_directory_rows from public;
grant select on public.donor_directory_rows to anon, authenticated, service_role;
revoke all on function public.refresh_donor_directory() from public, anon, authenticated;
