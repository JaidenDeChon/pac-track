-- The officials directory, computed once per load instead of on every page view.
--
-- public.officials_directory joined every person to their terms, candidacies, money and votes on each
-- call: about 5,200 people and 9,000 terms, 200 ms on the live database however warm it was.
--
-- public.officials_directory_rows holds one row per person and period, with the same figures, data dates
-- and filings the function returned. The nightly ingest rebuilds it after the jobs that feed it
-- (ingest/lib/derived.ts), and officials_directory now filters, sorts and pages those rows. Each kind of
-- money stays its own column; none are added together.
--
-- Status (incumbent, challenger, former) is worked out when the rows are built, so a term that starts or
-- ends shows after that night's load, along with the new members it brings.

create table public.officials_directory_rows (
  -- A cycle with money on file, 'career' for all of them, or 'none' for a cycle with none on file.
  period text not null,
  person_id uuid not null references public.people (id) on delete cascade,
  slug text not null,
  full_name text not null,
  first_name text,
  last_name text not null,
  status text not null check (status in ('incumbent', 'challenger', 'former')),
  state text not null,
  state_name text not null,
  chamber text not null,
  district text,
  party text,
  party_group text not null check (party_group in ('dem', 'rep', 'oth')),
  on_ballot boolean not null,
  first_term_on date,
  from_pacs numeric,
  from_individuals numeric,
  direct_as_of date,
  direct_filing_id text,
  outside_support numeric,
  outside_oppose numeric,
  outside_as_of date,
  outside_filing_id text,
  votes_cast integer,
  votes_with_party integer,
  votes_compared_party text,
  votes_by_caucus boolean not null,
  votes_as_of date,
  primary key (period, person_id)
);

comment on table public.officials_directory_rows is
  'One row per person in the officials directory and period (a cycle, ''career'', or ''none'' for a cycle with no money on file), each figure with its data date and filing. Rebuilt by the ingest (public.refresh_officials_directory). Read through public.officials_directory.';

alter table public.officials_directory_rows enable row level security;
create policy "public read" on public.officials_directory_rows for select to anon, authenticated using (true);
revoke all on public.officials_directory_rows from public, anon, authenticated;
grant select on public.officials_directory_rows to anon, authenticated, service_role;

-- Rebuilds the rows. Readers keep the old ones until it commits; a second rebuild waits for the first.
-- The caller names the current cycle, so it is set in one place (CURRENT_CYCLE in shared/utils/period.ts).
create function public.refresh_officials_directory(
  p_current_cycle smallint,
  p_today date default current_date
) returns void
language sql security invoker set search_path = ''
as $$
  lock table public.officials_directory_rows in share row exclusive mode;
  delete from public.officials_directory_rows;
  insert into public.officials_directory_rows
  with state_names (code, name) as (
    values
      ('al', 'Alabama'), ('ak', 'Alaska'), ('as', 'American Samoa'), ('az', 'Arizona'), ('ar', 'Arkansas'),
      ('ca', 'California'), ('co', 'Colorado'), ('ct', 'Connecticut'), ('de', 'Delaware'),
      ('dc', 'District of Columbia'), ('fl', 'Florida'), ('ga', 'Georgia'), ('gu', 'Guam'), ('hi', 'Hawaii'),
      ('id', 'Idaho'), ('il', 'Illinois'), ('in', 'Indiana'), ('ia', 'Iowa'), ('ks', 'Kansas'),
      ('ky', 'Kentucky'), ('la', 'Louisiana'), ('me', 'Maine'), ('md', 'Maryland'), ('ma', 'Massachusetts'),
      ('mi', 'Michigan'), ('mn', 'Minnesota'), ('ms', 'Mississippi'), ('mo', 'Missouri'), ('mt', 'Montana'),
      ('ne', 'Nebraska'), ('nv', 'Nevada'), ('nh', 'New Hampshire'), ('nj', 'New Jersey'),
      ('nm', 'New Mexico'), ('ny', 'New York'), ('nc', 'North Carolina'), ('nd', 'North Dakota'),
      ('mp', 'Northern Mariana Islands'), ('oh', 'Ohio'), ('ok', 'Oklahoma'), ('or', 'Oregon'),
      ('pa', 'Pennsylvania'), ('pr', 'Puerto Rico'), ('ri', 'Rhode Island'), ('sc', 'South Carolina'),
      ('sd', 'South Dakota'), ('tn', 'Tennessee'), ('tx', 'Texas'), ('vi', 'U.S. Virgin Islands'),
      ('ut', 'Utah'), ('vt', 'Vermont'), ('va', 'Virginia'), ('wa', 'Washington'), ('wv', 'West Virginia'),
      ('wi', 'Wisconsin'), ('wy', 'Wyoming')
  ),
  current_term as (
    select distinct on (t.person_id) t.person_id, t.state, t.chamber, t.district, t.party
    from public.terms t
    where t.jurisdiction = 'us' and t.start_date <= p_today and (t.end_date is null or t.end_date > p_today)
    order by t.person_id, t.start_date desc
  ),
  last_term as (
    select distinct on (t.person_id) t.person_id, t.state, t.chamber, t.district, t.party
    from public.terms t
    where t.jurisdiction = 'us' and t.start_date <= p_today
    order by t.person_id, t.start_date desc
  ),
  first_term as (
    select t.person_id, min(t.start_date) as first_on
    from public.terms t
    where t.jurisdiction = 'us' and t.start_date <= p_today
    group by t.person_id
  ),
  -- The person's candidacy in the cycle: a regular race before a special one.
  running as (
    select distinct on (c.person_id) c.person_id, c.party, r.state, r.chamber, r.district,
      (r.year = p_current_cycle and c.on_ballot is true and c.withdrew_on is null) as on_ballot
    from public.candidacies c
    join public.races r on r.id = c.race_id
    where r.jurisdiction = 'us' and r.year between p_current_cycle - 1 and p_current_cycle
    order by c.person_id, (r.election_type = 'special'), r.year desc, (c.withdrew_on is not null)
  ),
  base as (
    select p.id, p.slug::text as slug, p.full_name, p.first_name, p.last_name,
      case when ct.person_id is not null then 'incumbent'
        when rn.person_id is not null then 'challenger'
        else 'former' end as status,
      coalesce(ct.state, rn.state, lt.state)::text as state,
      coalesce(ct.chamber, rn.chamber, lt.chamber) as chamber,
      case when ct.person_id is not null then ct.district
        when rn.person_id is not null then rn.district
        else lt.district end as district,
      coalesce(ct.party, rn.party, lt.party)::text as party,
      coalesce(rn.on_ballot, false) as on_ballot,
      ft.first_on
    from public.people p
    left join current_term ct on ct.person_id = p.id
    left join running rn on rn.person_id = p.id
    left join last_term lt on lt.person_id = p.id
    left join first_term ft on ft.person_id = p.id
    where ct.person_id is not null or rn.person_id is not null or lt.person_id is not null
  ),
  periods as (
    select c.cycle::text as period, c.cycle
    from (select distinct m.cycle from public.recipient_cycle_totals m where m.jurisdiction = 'us') c
    union all select 'career', null::smallint
    union all select 'none', null::smallint
  ),
  money as (
    select d.period, m.person_id,
      sum(m.direct_pac + m.direct_party) filter (where m.direct_as_of is not null) as from_pacs,
      sum(m.direct_individual) filter (where m.direct_as_of is not null) as from_individuals,
      max(m.direct_as_of) as direct_as_of,
      (array_agg(m.direct_filing_id order by m.cycle desc) filter (where m.direct_as_of is not null))[1] as direct_filing_id,
      sum(m.outside_support) filter (where m.outside_as_of is not null) as outside_support,
      sum(m.outside_oppose) filter (where m.outside_as_of is not null) as outside_oppose,
      max(m.outside_as_of) as outside_as_of,
      (array_agg(m.outside_filing_id order by m.cycle desc) filter (where m.outside_as_of is not null))[1] as outside_filing_id
    from periods d
    join public.recipient_cycle_totals m on m.jurisdiction = 'us' and (d.period = 'career' or m.cycle = d.cycle)
    where d.period <> 'none'
    group by d.period, m.person_id
  ),
  vote_stats as (
    select v.person_id,
      sum(v.votes_cast)::integer as votes_cast,
      sum(v.votes_with_party)::integer as votes_with_party,
      (array_agg(v.compared_party order by v.last_vote_on desc nulls last))[1]::text as compared_party,
      bool_or(v.by_caucus) as by_caucus,
      max(v.as_of) as as_of
    from public.person_vote_stats v
    where v.jurisdiction = 'us'
    group by v.person_id
    having sum(v.votes_cast) > 0
  )
  select d.period, b.id, b.slug, b.full_name, b.first_name, b.last_name, b.status, b.state,
    coalesce(s.name, upper(b.state)), b.chamber, b.district, b.party,
    case when b.party in ('DEM', 'DFL') then 'dem' when b.party = 'REP' then 'rep' else 'oth' end,
    b.on_ballot, b.first_on,
    m.from_pacs, m.from_individuals, m.direct_as_of, m.direct_filing_id,
    m.outside_support, m.outside_oppose, m.outside_as_of, m.outside_filing_id,
    vs.votes_cast, vs.votes_with_party, vs.compared_party, coalesce(vs.by_caucus, false), vs.as_of
  from base b
  cross join periods d
  left join state_names s on s.code = b.state
  left join money m on m.period = d.period and m.person_id = b.id
  left join vote_stats vs on vs.person_id = b.id;
$$;

comment on function public.refresh_officials_directory is
  'Rebuilds public.officials_directory_rows as of p_today. Called by the ingest after the jobs that load people, terms, candidacies, money and votes.';

revoke all on function public.refresh_officials_directory from public, anon, authenticated;

-- Same arguments and result as before, so the app that is live when this runs keeps working. p_current_cycle is
-- no longer read here: the rebuild uses it. p_today still counts the years in office.
create or replace function public.officials_directory(
  p_cycle smallint default 2026,
  p_state text default null,
  p_parties text[] default null,
  p_chamber text default null,
  p_status text default null,
  p_ballot boolean default false,
  p_sort text default 'state',
  p_desc boolean default false,
  p_limit integer default 50,
  p_offset integer default 0,
  p_current_cycle smallint default 2026,
  p_today date default current_date
) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with matched as (
    select r.*,
      case p_sort
        when 'pacs' then r.from_pacs
        when 'individuals' then r.from_individuals
        when 'outside-for' then r.outside_support
        when 'outside-against' then r.outside_oppose
        when 'votes-with-party' then r.votes_with_party::numeric / nullif(r.votes_cast, 0)
        when 'years' then (p_today - r.first_term_on)::numeric
      end as sort_value
    from public.officials_directory_rows r
    where r.period = case
        when p_cycle is null then 'career'
        when exists (select 1 from public.officials_directory_rows x where x.period = p_cycle::text) then p_cycle::text
        else 'none' end
      and (p_state is null or r.state = lower(p_state))
      and (coalesce(cardinality(p_parties), 0) = 0 or r.party_group = any (p_parties))
      and (p_chamber is null
        or (p_chamber = 'house' and r.chamber = 'lower')
        or (p_chamber = 'senate' and r.chamber = 'upper'))
      and (p_status is null or r.status = p_status)
      and (not coalesce(p_ballot, false) or r.on_ballot)
  ),
  -- Sorting by state (the default, and any unknown sort) groups rows by state name.
  sort_mode as (
    select case when p_sort in ('name', 'pacs', 'individuals', 'outside-for', 'outside-against', 'votes-with-party', 'years')
      then p_sort else 'state' end as mode
  ),
  ranked as (
    select x.*,
      count(*) over (partition by x.state) as state_count,
      row_number() over (order by
        case when m.mode = 'name' and not p_desc then x.last_name end asc,
        case when m.mode = 'name' and not p_desc then x.first_name end asc,
        case when m.mode = 'name' and p_desc then x.last_name end desc,
        case when m.mode = 'name' and p_desc then x.first_name end desc,
        case when m.mode = 'state' and not p_desc then x.state_name end asc,
        case when m.mode = 'state' and p_desc then x.state_name end desc,
        -- Money, votes and years: people with no figure go last either way.
        case when not p_desc then x.sort_value end asc nulls last,
        case when p_desc then x.sort_value end desc nulls last,
        -- Within a state: Senate, then House by district; incumbents first.
        case when m.mode = 'state' then (x.chamber = 'lower') end,
        case when m.mode = 'state' then x.district end,
        case when m.mode = 'state' then array_position(array['incumbent', 'challenger', 'former'], x.status) end,
        x.last_name, x.first_name, x.slug
      ) as position
    from matched x cross join sort_mode m
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', y.slug,
        'full_name', y.full_name,
        'first_name', y.first_name,
        'last_name', y.last_name,
        'status', y.status,
        'state', y.state,
        'state_name', y.state_name,
        'state_count', y.state_count,
        'chamber', case y.chamber when 'lower' then 'house' when 'upper' then 'senate' end,
        'district', y.district,
        'party', y.party,
        'party_group', y.party_group,
        'on_ballot', y.on_ballot,
        'first_term_on', y.first_term_on,
        'from_pacs', y.from_pacs,
        'from_individuals', y.from_individuals,
        'direct_as_of', y.direct_as_of,
        'direct_filing_id', y.direct_filing_id,
        'outside_support', y.outside_support,
        'outside_oppose', y.outside_oppose,
        'outside_as_of', y.outside_as_of,
        'outside_filing_id', y.outside_filing_id,
        'votes_cast', y.votes_cast,
        'votes_with_party', y.votes_with_party,
        'votes_compared_party', y.votes_compared_party,
        'votes_by_caucus', y.votes_by_caucus,
        'votes_as_of', y.votes_as_of
      ) order by y.position)
      from (
        select * from ranked
        order by position
        limit least(greatest(coalesce(p_limit, 50), 1), 200)
        offset greatest(coalesce(p_offset, 0), 0)
      ) y
    ), '[]'::jsonb)
  )
$$;

comment on function public.officials_directory is
  'Officials & Candidates directory page: filtered, sorted, paged rows with separate money figures and their stamps. Reads public.officials_directory_rows, which the ingest rebuilds. See docs/PLAN.md, Decisions.';

-- The first build; the ingest makes the rest.
select public.refresh_officials_directory(p_current_cycle => 2026::smallint);
