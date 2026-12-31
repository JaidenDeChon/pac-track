-- Donor pages (/donors and /donors/[slug]): committees as givers and spenders.
-- Draft for the maintainer's review (docs/design-drafts/donors.md).
--
-- public.donor_profile(slug, cycle): one committee's giving to candidates, its
-- outside spending for and against them, month by month, with the recipient
-- behind every row.
-- public.donor_directory(...): committees that gave to candidates or spent on
-- them, one row each, filtered, sorted and paged.
--
-- Rules these functions keep (CLAUDE.md, docs/PLAN.md):
-- * Kinds of money stay apart: direct contributions, the committee's share of
--   joint fundraising gifts and outside spending (supporting and opposing
--   separately) each come back in their own field with their own data date
--   and filing. Nothing here adds them together.
-- * Career figures add one kind of money across cycles only, and keep the
--   newest data date and the filing of the newest cycle that has that kind.
-- * A campaign committee's transfers to its own candidate are left out: they
--   move money inside one campaign and are not gifts to another candidate.
-- * Committees only. Individual donors are not listed or profiled here: they
--   appear on recipients' pages only, at $1,000 or more to one recipient in a
--   cycle. Donor matching (donor_canonical) merges individual records only, so
--   a committee's donor record is always its own canonical record and these
--   functions read recipient_donor_totals directly, by the committee's record.
--
-- security invoker: readers see the rows the tables' row-level security gives
-- them (public read). Called through PostgREST as /rest/v1/rpc/<name>.

-- Kind of committee as the directory groups it, from FEC Form 1 type and designation.
create function public.donor_committee_kind(p_type text, p_designation text, p_filer_type text)
returns text
language sql immutable set search_path = '' as $$
  select case
    when p_type in ('X', 'Y', 'Z') or p_filer_type = 'party' then 'party'
    when p_type in ('H', 'S', 'P') or p_filer_type = 'candidate' then 'campaign'
    when p_designation = 'D' then 'leadership'
    when p_type in ('O', 'U', 'I') then 'super'
    when p_type in ('N', 'Q', 'V', 'W') or p_filer_type = 'pac' then 'pac'
    else 'other'
  end
$$;

-- A recipient as the donor pages show them: name, party and seat for the period.
-- The seat is the newest race the person ran in during the period, else their
-- newest term; the party is that race's, else that term's.
create function public.donor_recipient(p_person uuid, p_cycle smallint)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  with
  race as (
    select r.jurisdiction, r.chamber, r.state, r.district, r.year, c.party
    from public.candidacies c join public.races r on r.id = c.race_id
    where c.person_id = p_person and (p_cycle is null or r.year = p_cycle)
    order by r.year desc, r.election_type = 'general' desc
    limit 1
  ),
  term as (
    select t.jurisdiction, t.chamber, t.state, t.district, t.party, t.start_date, t.end_date
    from public.terms t where t.person_id = p_person
    order by t.start_date desc
    limit 1
  )
  select jsonb_build_object(
    'slug', p.slug, 'full_name', p.full_name, 'first_name', p.first_name, 'last_name', p.last_name,
    'party', coalesce((select party from race), (select party from term)),
    'jurisdiction', coalesce((select jurisdiction from race), (select jurisdiction from term)),
    'chamber', coalesce((select chamber from race), (select chamber from term)),
    'state', coalesce((select state from race), (select state from term)),
    'district', case when exists (select 1 from race) then (select district from race) else (select district from term) end,
    'in_office', exists (select 1 from term where end_date is null or end_date >= current_date)
  )
  from public.people p where p.id = p_person
$$;

create function public.donor_profile(p_slug text, p_cycle smallint default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_committee public.committees;
  v_donor uuid;
  v_redirect text;
  v_result jsonb;
begin
  select * into v_committee from public.committees where slug = p_slug;

  if v_committee.id is null then
    -- An FEC committee ID redirects to the slug.
    select c.slug into v_redirect from public.committees c where c.fec_id = upper(p_slug);
    if v_redirect is not null then
      return jsonb_build_object('redirect', v_redirect);
    end if;
    return null;
  end if;

  select d.id into v_donor from public.donors d where d.committee_id = v_committee.id;

  with
  gifts as (
    select t.person_id,
      sum(t.direct) as direct, sum(t.direct_count) as direct_count,
      sum(t.jfc) as jfc, sum(t.jfc_count) as jfc_count,
      min(t.first_on) as first_on, max(t.last_on) as last_on, max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_donor_totals t
    where t.donor_id = v_donor and (p_cycle is null or t.cycle = p_cycle)
      -- A campaign's transfers to its own candidate are not gifts to another candidate.
      and not exists (select 1 from public.committee_candidates cc
        where cc.committee_id = v_committee.id and cc.person_id = t.person_id)
    group by t.person_id
    having sum(t.direct) <> 0 or sum(t.jfc) <> 0
  ),
  spending as (
    select t.person_id,
      sum(t.supports) as supports, sum(t.supports_count) as supports_count,
      sum(t.opposes) as opposes, sum(t.opposes_count) as opposes_count,
      max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc, t.as_of desc))[1] as filing_id
    from public.recipient_spender_totals t
    where t.committee_id = v_committee.id and (p_cycle is null or t.cycle = p_cycle)
    group by t.person_id
    having sum(t.supports) <> 0 or sum(t.opposes) <> 0
  ),
  totals as (
    select
      coalesce(sum(g.direct), 0) as direct, coalesce(sum(g.direct_count), 0) as direct_count,
      count(*) filter (where g.direct > 0) as direct_recipients,
      max(g.as_of) filter (where g.direct <> 0) as direct_as_of,
      (array_agg(g.filing_id order by g.as_of desc, g.filing_id desc) filter (where g.direct <> 0))[1] as direct_filing_id,
      coalesce(sum(g.jfc), 0) as jfc, coalesce(sum(g.jfc_count), 0) as jfc_count,
      count(*) filter (where g.jfc > 0) as jfc_recipients,
      max(g.as_of) filter (where g.jfc <> 0) as jfc_as_of,
      (array_agg(g.filing_id order by g.as_of desc, g.filing_id desc) filter (where g.jfc <> 0))[1] as jfc_filing_id
    from gifts g
  ),
  spend_totals as (
    select
      coalesce(sum(s.supports), 0) as supports, coalesce(sum(s.supports_count), 0) as supports_count,
      count(*) filter (where s.supports > 0) as supports_recipients,
      coalesce(sum(s.opposes), 0) as opposes, coalesce(sum(s.opposes_count), 0) as opposes_count,
      count(*) filter (where s.opposes > 0) as opposes_recipients,
      max(s.as_of) as outside_as_of,
      (array_agg(s.filing_id order by s.as_of desc, s.filing_id desc))[1] as outside_filing_id
    from spending s
  ),
  people as (
    select coalesce(g.person_id, s.person_id) as person_id from gifts g full join spending s using (person_id)
  ),
  recipients as (
    select x.person_id, public.donor_recipient(x.person_id, p_cycle) as card from people x
  ),
  -- Direct contributions by month, from the committee's own transactions.
  gift_months as (
    select to_char(date_trunc('month', c.contributed_on), 'YYYY-MM') as month,
      sum(c.amount) as amount, count(*) as count, max(c.as_of) as as_of,
      (array_agg(c.filing_id order by c.contributed_on desc, c.filing_id desc))[1] as filing_id
    from public.contributions c
    where c.donor_id = v_donor and c.recipient_person_id is not null
      and c.contributed_on is not null and (p_cycle is null or c.cycle = p_cycle)
      and not exists (select 1 from public.committee_candidates cc
        where cc.committee_id = v_committee.id and cc.person_id = c.recipient_person_id)
    group by 1
  ),
  -- Outside spending by month, supporting and opposing apart, by the date first made public.
  spend_months as (
    select to_char(date_trunc('month', coalesce(o.disseminated_on, o.spent_on)), 'YYYY-MM') as month,
      sum(o.amount) filter (where o.stance = 'supports') as supports,
      sum(o.amount) filter (where o.stance = 'opposes') as opposes,
      count(*) as count, max(o.as_of) as as_of,
      (array_agg(o.filing_id order by coalesce(o.disseminated_on, o.spent_on) desc, o.filing_id desc))[1] as filing_id
    from public.outside_spending o
    where o.spender_committee_id = v_committee.id
      and coalesce(o.disseminated_on, o.spent_on) is not null and (p_cycle is null or o.cycle = p_cycle)
    group by 1
  ),
  cycles as (
    select jsonb_agg(distinct y order by y desc) as list from (
      select t.cycle as y from public.recipient_donor_totals t where t.donor_id = v_donor
      union select s.cycle from public.recipient_spender_totals s where s.committee_id = v_committee.id
    ) c
  )
  select jsonb_build_object(
    'committee', jsonb_build_object(
      'slug', v_committee.slug, 'name', v_committee.name, 'fec_id', v_committee.fec_id,
      'jurisdiction', v_committee.jurisdiction, 'state_filer_id', v_committee.state_filer_id,
      'committee_type', v_committee.committee_type, 'designation', v_committee.designation,
      'org_type', v_committee.org_type, 'connected_org', v_committee.connected_org,
      'party', v_committee.party, 'state', v_committee.state, 'website', v_committee.website,
      'kind', public.donor_committee_kind(v_committee.committee_type, v_committee.designation, v_committee.filer_type),
      'as_of', v_committee.as_of, 'source_filing_id', v_committee.source_filing_id,
      'logo_path', case when v_committee.logo_removed_at is null then v_committee.logo_path end
    ),
    'cycle', p_cycle,
    'cycles', coalesce((select list from cycles), '[]'),
    'totals', (select to_jsonb(t) || to_jsonb(s) from totals t, spend_totals s),
    'recipients', coalesce((select jsonb_agg(r.card || jsonb_build_object(
        'direct', coalesce(g.direct, 0), 'direct_count', coalesce(g.direct_count, 0),
        'jfc', coalesce(g.jfc, 0), 'jfc_count', coalesce(g.jfc_count, 0),
        'first_on', g.first_on, 'last_on', g.last_on,
        'gift_as_of', g.as_of, 'gift_filing_id', g.filing_id,
        'supports', coalesce(s.supports, 0), 'supports_count', coalesce(s.supports_count, 0),
        'opposes', coalesce(s.opposes, 0), 'opposes_count', coalesce(s.opposes_count, 0),
        'spend_as_of', s.as_of, 'spend_filing_id', s.filing_id
      ) order by coalesce(g.direct, 0) desc, coalesce(s.supports, 0) desc, r.card->>'full_name')
      from recipients r
      left join gifts g on g.person_id = r.person_id
      left join spending s on s.person_id = r.person_id), '[]'),
    'gift_months', coalesce((select jsonb_agg(to_jsonb(m) order by m.month) from gift_months m), '[]'),
    'spend_months', coalesce((select jsonb_agg(jsonb_build_object(
        'month', m.month, 'supports', coalesce(m.supports, 0), 'opposes', coalesce(m.opposes, 0),
        'count', m.count, 'as_of', m.as_of, 'filing_id', m.filing_id
      ) order by m.month) from spend_months m), '[]')
  ) into v_result;

  return v_result;
end
$$;

-- Committees that gave to candidates or spent on them in the period, one row each.
-- p_kind: pac, leadership, super, party, campaign, other (donor_committee_kind), or null for all.
-- p_sort: direct (default), supports, opposes, recipients, name. Ties sort by name.
create function public.donor_directory(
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
  gifts as (
    select d.id as donor_id, d.committee_id, t.person_id,
      sum(t.direct) as direct, sum(t.direct_count) as direct_count, max(t.as_of) as as_of
    from public.recipient_donor_totals t
    join public.donors d on d.id = t.donor_id and d.kind = 'committee'
    where (p_cycle is null or t.cycle = p_cycle) and t.jurisdiction = 'us'
      -- A campaign's transfers to its own candidate are not gifts to another candidate.
      and not exists (select 1 from public.committee_candidates cc
        where cc.committee_id = d.committee_id and cc.person_id = t.person_id)
    group by d.id, d.committee_id, t.person_id
  ),
  -- Recipient party for the split: the race the person ran in during the period, else their newest term.
  parties as materialized (
    select g.person_id, coalesce(
      (select c.party from public.candidacies c join public.races r on r.id = c.race_id
        where c.person_id = g.person_id and (p_cycle is null or r.year = p_cycle)
        order by r.year desc, r.election_type = 'general' desc limit 1),
      (select t.party from public.terms t where t.person_id = g.person_id order by t.start_date desc limit 1)
    ) as party
    from (select distinct person_id from gifts) g
  ),
  giving as (
    select g.committee_id, g.donor_id,
      sum(g.direct) as direct, sum(g.direct_count) as direct_count,
      count(*) filter (where g.direct > 0) as recipients,
      sum(g.direct) filter (where g.direct > 0 and p.party in ('DEM', 'DFL')) as to_dem,
      sum(g.direct) filter (where g.direct > 0 and p.party = 'REP') as to_rep,
      sum(g.direct) filter (where g.direct > 0 and (p.party is null or p.party not in ('DEM', 'DFL', 'REP'))) as to_other,
      max(g.as_of) as as_of
    from gifts g join parties p using (person_id)
    group by g.committee_id, g.donor_id
  ),
  spending as (
    select t.committee_id,
      sum(t.supports) as supports, sum(t.supports_count) as supports_count,
      sum(t.opposes) as opposes, sum(t.opposes_count) as opposes_count,
      max(t.as_of) as as_of
    from public.recipient_spender_totals t
    where (p_cycle is null or t.cycle = p_cycle) and t.jurisdiction = 'us'
    group by t.committee_id
  ),
  rows as (
    select c.id as committee_id, g.donor_id, c.slug, c.name, c.fec_id, c.committee_type, c.designation, c.connected_org, c.state, c.party,
      public.donor_committee_kind(c.committee_type, c.designation, c.filer_type) as kind,
      coalesce(g.direct, 0) as direct, coalesce(g.direct_count, 0) as direct_count, coalesce(g.recipients, 0) as recipients,
      coalesce(g.to_dem, 0) as to_dem, coalesce(g.to_rep, 0) as to_rep, coalesce(g.to_other, 0) as to_other,
      g.as_of as direct_as_of,
      coalesce(s.supports, 0) as supports, coalesce(s.supports_count, 0) as supports_count,
      coalesce(s.opposes, 0) as opposes, coalesce(s.opposes_count, 0) as opposes_count,
      s.as_of as outside_as_of
    from public.committees c
    left join giving g on g.committee_id = c.id
    left join spending s on s.committee_id = c.id
    where (g.committee_id is not null and g.direct <> 0) or (s.committee_id is not null and (s.supports <> 0 or s.opposes <> 0))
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
  ),
  -- Filing behind each figure, looked up for the rows shown only: the newest filing
  -- of the newest cycle in the period that has that kind of money.
  stamped as (
    select pg.*,
      (select t.source_filing_id from public.recipient_donor_totals t
        where t.donor_id = pg.donor_id and t.jurisdiction = 'us' and (p_cycle is null or t.cycle = p_cycle) and t.direct <> 0
          and not exists (select 1 from public.committee_candidates cc
            where cc.committee_id = pg.committee_id and cc.person_id = t.person_id)
        order by t.cycle desc, t.as_of desc, length(t.source_filing_id) desc, t.source_filing_id desc limit 1) as direct_filing_id,
      (select t.source_filing_id from public.recipient_spender_totals t
        where t.committee_id = pg.committee_id and t.jurisdiction = 'us' and (p_cycle is null or t.cycle = p_cycle)
        order by t.cycle desc, t.as_of desc, length(t.source_filing_id) desc, t.source_filing_id desc limit 1) as outside_filing_id
    from page pg
  )
  select jsonb_build_object(
    'cycle', p_cycle,
    'total', (select count(*) from filtered),
    'as_of', (select max(greatest(direct_as_of, outside_as_of)) from filtered),
    'kinds', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) as n from rows group by kind) k), '{}'),
    'rows', coalesce((select jsonb_agg(to_jsonb(o) - 'n' - 'committee_id' - 'donor_id' order by o.n) from stamped o), '[]')
  )
$$;

comment on function public.donor_profile(text, smallint) is
  'Donor page data for one committee: its gifts to candidates, its share of joint fundraising gifts and its outside spending for and against them (each its own figure with its data date and filing), by recipient and by month. Null cycle = career. An FEC committee ID returns {redirect: slug}.';
comment on function public.donor_directory(smallint, text, text, text, text, text, integer, integer) is
  'Donors directory: committees that gave to candidates or spent on them in the period, with direct gifts, recipients, a party split of direct gifts and outside spending for and against, never added together. Committees only.';

revoke all on function public.donor_committee_kind(text, text, text) from public;
revoke all on function public.donor_recipient(uuid, smallint) from public;
revoke all on function public.donor_profile(text, smallint) from public;
revoke all on function public.donor_directory(smallint, text, text, text, text, text, integer, integer) from public;
grant execute on function public.donor_committee_kind(text, text, text) to anon, authenticated, service_role;
grant execute on function public.donor_recipient(uuid, smallint) to anon, authenticated, service_role;
grant execute on function public.donor_profile(text, smallint) to anon, authenticated, service_role;
grant execute on function public.donor_directory(smallint, text, text, text, text, text, integer, integer) to anon, authenticated, service_role;
