-- Officials & Candidates directory (/officials).
--
-- One row per person who has held a federal seat (terms since 2003, as loaded)
-- or is a candidate in the current cycle, with filters, sorting and paging done
-- here so the app reads one page at a time.
--
-- Status (docs/PLAN.md "Decisions"):
--   incumbent   holds a federal term on p_today
--   challenger  holds none, and has a federal candidacy in p_current_cycle
--   former      held a federal term before, holds none, and is not a candidate in p_current_cycle
--
-- p_cycle picks the money period: a cycle, or null for career. Returns
-- { total, rows } with one page of rows; every row also carries state_count,
-- the number of matching people in its state, for the state group headers.
-- Called by the app through PostgREST as /rest/v1/rpc/officials_directory.
--
-- Money is federal only (jurisdiction 'us'), each figure separate, never added
-- to another: from PACs (direct PAC and party contributions), from individuals
-- (itemized direct, without conduit earmarks), outside spending supporting and
-- outside spending opposing. Each figure carries the data date and latest
-- filing of its kind; a kind that has not been loaded is null, and the app
-- shows nothing for it. Career adds one kind of money across cycles only, and
-- stamps the newest data date and the filing of the newest cycle with that kind.
--
-- Votes with party covers the whole federal record in both chambers, whatever
-- the period, and is null for anyone with no compared votes (challengers and
-- independents with no caucus).

create function public.officials_directory(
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
  money as (
    select m.person_id,
      case when bool_or(m.direct_as_of is not null)
        then sum(m.direct_pac + m.direct_party) filter (where m.direct_as_of is not null) end as from_pacs,
      case when bool_or(m.direct_as_of is not null)
        then sum(m.direct_individual) filter (where m.direct_as_of is not null) end as from_individuals,
      max(m.direct_as_of) as direct_as_of,
      (array_agg(m.direct_filing_id order by m.cycle desc) filter (where m.direct_as_of is not null))[1] as direct_filing_id,
      case when bool_or(m.outside_as_of is not null)
        then sum(m.outside_support) filter (where m.outside_as_of is not null) end as outside_support,
      case when bool_or(m.outside_as_of is not null)
        then sum(m.outside_oppose) filter (where m.outside_as_of is not null) end as outside_oppose,
      max(m.outside_as_of) as outside_as_of,
      (array_agg(m.outside_filing_id order by m.cycle desc) filter (where m.outside_as_of is not null))[1] as outside_filing_id
    from public.recipient_cycle_totals m
    where m.jurisdiction = 'us' and (p_cycle is null or m.cycle = p_cycle)
    group by m.person_id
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
  ),
  rows as (
    select b.*,
      coalesce(s.name, upper(b.state)) as state_name,
      case when b.party in ('DEM', 'DFL') then 'dem' when b.party = 'REP' then 'rep' else 'oth' end as party_group,
      m.from_pacs, m.from_individuals, m.direct_as_of, m.direct_filing_id,
      m.outside_support, m.outside_oppose, m.outside_as_of, m.outside_filing_id,
      vs.votes_cast, vs.votes_with_party, vs.compared_party, vs.by_caucus, vs.as_of as votes_as_of
    from base b
    left join state_names s on s.code = b.state
    left join money m on m.person_id = b.id
    left join vote_stats vs on vs.person_id = b.id
  ),
  matched as (
    select r.*,
      case p_sort
        when 'pacs' then r.from_pacs
        when 'individuals' then r.from_individuals
        when 'outside-for' then r.outside_support
        when 'outside-against' then r.outside_oppose
        when 'votes-with-party' then r.votes_with_party::numeric / nullif(r.votes_cast, 0)
        when 'years' then (p_today - r.first_on)::numeric
      end as sort_value
    from rows r
    where (p_state is null or r.state = lower(p_state))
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
        'first_term_on', y.first_on,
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
        'votes_compared_party', y.compared_party,
        'votes_by_caucus', coalesce(y.by_caucus, false),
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
  'Officials & Candidates directory page: filtered, sorted, paged rows with separate money figures and their stamps. See docs/PLAN.md, Decisions.';

revoke all on function public.officials_directory from public;
grant execute on function public.officials_directory to anon, authenticated, service_role;
