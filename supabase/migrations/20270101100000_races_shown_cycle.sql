-- Races in the place lookup and in search, for the cycle the site shows.
--
-- lookup_seats, lookup_zip and search_all took the cycle from the date. On January 1, 2027 that moved them to
-- 2028, which has no races yet, while every other page still shows 2026: a ZIP code listed no races, and a
-- 2026 candidate who holds no office came back as a former official with no party, state or seat.
--
-- The caller now names the cycle in p_cycle, as officials_directory's caller does, so it is set in one place
-- (CURRENT_CYCLE in shared/utils/period.ts). Without it the cycle still follows the date, so the app deployed
-- before this change keeps working.

drop function public.lookup_zip(text, date);
drop function public.lookup_seats(jsonb, date);
drop function public.search_all(text, text, integer, text, integer, date);

-- As in 20261220020000_search.sql, with p_cycle: candidates are people running in that cycle or later.
create function public.search_all(
  p_q text,
  p_bill_type text default null,
  p_bill_number integer default null,
  p_id text default null,
  p_limit integer default 5,
  p_on date default current_date,
  p_cycle smallint default null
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
      where cd.person_id = h.id and r.year >= coalesce(p_cycle, public.cycle_on(p_on)) and cd.withdrew_on is null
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

-- As in 20261220020000_search.sql, with p_cycle: the cycle whose races are listed.
create function public.lookup_seats(p_seats jsonb, p_on date default current_date, p_cycle smallint default null)
returns jsonb
language sql stable set search_path = '' as $$
  with params as (
    select public.congress_on(p_on) as congress, c.cycle, ((c.cycle - 1788) / 2 + 1)::smallint as race_congress
    from (select coalesce(p_cycle, public.cycle_on(p_on)) as cycle) c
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

-- As in 20261220020000_search.sql, with p_cycle.
create function public.lookup_zip(p_zip text, p_on date default current_date, p_cycle smallint default null)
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
    p_on, p_cycle
  ) || jsonb_build_object(
    'zcta_districts', coalesce((select jsonb_agg(jsonb_build_object(
        'congress', congress, 'state', state, 'district', district, 'land_share', land_share
      ) order by land_share desc, state, district) from shown), '[]'::jsonb),
    'as_of', (select max(as_of) from shown),
    'source_url', (select min(source_url) from shown)
  )
$$;

grant execute on function public.search_all(text, text, integer, text, integer, date, smallint) to anon, authenticated;
grant execute on function public.lookup_seats(jsonb, date, smallint) to anon, authenticated;
grant execute on function public.lookup_zip(text, date, smallint) to anon, authenticated;
