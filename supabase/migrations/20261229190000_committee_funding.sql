-- "Funded by" on donor pages: where a PAC, party or other committee's own money came from
-- (ingest/jobs/fec-committee-funding.ts), and the total receipts its reports give
-- (ingest/jobs/fec-summaries.ts).
--
-- * Contributions, earmarked contributions and transfers in are separate rows with separate totals
--   (the `money` column). Nothing here adds one to another.
-- * Individuals are named at $1,000 or more to the committee in a cycle. The key that tells two
--   people of one name apart is made from the name and ZIP code, so the rows are closed to the
--   public key: public.donor_funding hands them out one committee at a time, with the name, employer,
--   occupation, amount, dates and filing only.
-- * The data date is on the totals and holds for every row of the same list.

create table public.committee_funders (
  committee_id uuid not null references public.committees (id) on delete cascade,
  cycle public.cycle not null,
  giver text not null check (giver in ('individual', 'employer', 'organization', 'committee')),
  money text not null check (money in ('direct', 'earmarked', 'transfer')),
  funder_key text not null,
  name text not null,
  employer text,
  occupation text,
  funder_committee_id uuid references public.committees (id) on delete cascade,
  linked_by_name boolean not null default false,
  amount public.usd not null check (amount > 0),
  gifts integer not null,
  first_on date,
  last_on date,
  source_filing_id text,
  primary key (committee_id, cycle, giver, money, funder_key),
  check (giver = 'individual' or (employer is null and occupation is null)),
  check (giver = 'committee' or funder_committee_id is null)
);
create index committee_funders_funder_idx on public.committee_funders (funder_committee_id) where funder_committee_id is not null;
create index committee_funders_cycle_idx on public.committee_funders (cycle);
comment on table public.committee_funders is
  'The largest givers to each committee, by kind of giver and kind of money, one list each. Individuals at $1,000 or more only; everyone else is summed by employer. linked_by_name: the filing gave the committee''s name and no FEC ID, and exactly one committee has that name.';

create table public.committee_funding_totals (
  committee_id uuid not null references public.committees (id) on delete cascade,
  cycle public.cycle not null,
  giver text not null check (giver in ('individual', 'employer', 'organization', 'committee')),
  money text not null check (money in ('direct', 'earmarked', 'transfer')),
  amount public.usd not null,
  gifts integer not null,
  funders integer not null,
  last_on date,
  as_of date not null,
  source_filing_id text,
  primary key (committee_id, cycle, giver, money)
);
create index committee_funding_totals_cycle_idx on public.committee_funding_totals (cycle, as_of desc);
comment on table public.committee_funding_totals is
  'Totals over every giver of a list in committee_funders, those too small to be stored there included. Net of refunds. Each row is one kind of money.';

create table public.fec_committee_summaries (
  committee_id uuid not null references public.committees (id) on delete cascade,
  cycle public.cycle not null,
  receipts public.usd not null,
  coverage_end_on date,
  as_of date not null,
  source_file text not null,
  primary key (committee_id, cycle)
);
comment on table public.fec_committee_summaries is
  'FEC PAC and party summary file (webk): total receipts through coverage_end_on, from the committee''s own reports. Its own figure: it includes gifts too small to itemize, loans and other receipts, and is never combined with the itemized totals.';

alter table public.committee_funders enable row level security;
alter table public.committee_funding_totals enable row level security;
alter table public.fec_committee_summaries enable row level security;
revoke all on public.committee_funders, public.committee_funding_totals, public.fec_committee_summaries from anon, authenticated;
grant select on public.committee_funding_totals, public.fec_committee_summaries to anon, authenticated;
create policy "public read" on public.committee_funding_totals for select to anon, authenticated using (true);
create policy "public read" on public.fec_committee_summaries for select to anon, authenticated using (true);

insert into public.ingest_expectations (source, max_run_age_hours, max_data_age_days, note) values
  ('fec-committee-funding', 36, 10, 'FEC indiv and oth files; the FEC rebuilds them weekly, on Sundays.');

-- Who funded one committee in the period (null = every cycle on file).
--
-- lists: one per kind of giver and kind of money, with its total, its largest rows, its data date
-- and its newest filing. Career adds one kind of money across cycles; `funders` is then null, since
-- a giver can be in more than one cycle.
-- candidate: set when this is a House or Senate campaign committee whose receipts are on the
-- candidate's own page and not here.
-- loaded_as_of: null until the ingest has loaded the period, so an empty list is not read as "none".
--
-- security definer, because committee_funders is closed to the public key (see above). It takes a
-- slug and a year, and returns one committee's rows.
create function public.donor_funding(p_slug text, p_cycle smallint default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with
  committee as (select c.id, c.jurisdiction, c.committee_type from public.committees c where c.slug = p_slug),
  totals as (
    select t.giver, t.money, sum(t.amount) as amount, sum(t.gifts) as gifts,
      case when count(*) = 1 then max(t.funders) end as funders,
      max(t.last_on) as last_on, max(t.as_of) as as_of,
      (array_agg(t.source_filing_id order by t.cycle desc))[1] as filing_id
    from public.committee_funding_totals t join committee c on c.id = t.committee_id
    where p_cycle is null or t.cycle = p_cycle
    group by t.giver, t.money
  ),
  funders as (
    select f.giver, f.money, f.funder_key,
      (array_agg(f.name order by f.cycle desc))[1] as name,
      (array_agg(f.employer order by f.cycle desc))[1] as employer,
      (array_agg(f.occupation order by f.cycle desc))[1] as occupation,
      (array_agg(f.funder_committee_id order by f.cycle desc))[1] as funder_committee_id,
      bool_and(f.linked_by_name) as linked_by_name,
      sum(f.amount) as amount, sum(f.gifts) as gifts, min(f.first_on) as first_on, max(f.last_on) as last_on,
      (array_agg(f.source_filing_id order by f.cycle desc))[1] as filing_id
    from public.committee_funders f join committee c on c.id = f.committee_id
    where p_cycle is null or f.cycle = p_cycle
    group by f.giver, f.money, f.funder_key
  ),
  rows as (
    select f.giver, f.money, jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'name', coalesce(g.name, f.name), 'slug', g.slug, 'fec_id', g.fec_id,
        'linked_by_name', case when f.linked_by_name then true end,
        'employer', f.employer, 'occupation', f.occupation,
        'amount', f.amount, 'gifts', f.gifts, 'first_on', f.first_on, 'last_on', f.last_on, 'filing_id', f.filing_id
      )) order by f.amount desc, f.name) as list
    from funders f left join public.committees g on g.id = f.funder_committee_id
    group by f.giver, f.money
  ),
  reported as (
    select sum(s.receipts) as receipts, max(s.coverage_end_on) as coverage_end_on, max(s.as_of) as as_of,
      (array_agg(s.source_file order by s.cycle desc))[1] as source_file
    from public.fec_committee_summaries s join committee c on c.id = s.committee_id
    where p_cycle is null or s.cycle = p_cycle
    having count(*) > 0
  ),
  candidate as (
    select p.slug, p.full_name
    from committee c
    join public.committee_candidates cc on cc.committee_id = c.id and cc.designation in ('P', 'A')
    join public.people p on p.id = cc.person_id
    where c.committee_type in ('H', 'S') and (p_cycle is null or cc.cycle = p_cycle)
    order by cc.cycle desc, cc.designation = 'P' desc, cc.person_id
    limit 1
  )
  select jsonb_build_object(
    'cycle', p_cycle,
    'jurisdiction', c.jurisdiction,
    'loaded_as_of', (select max(t.as_of) from public.committee_funding_totals t where p_cycle is null or t.cycle = p_cycle),
    'candidate', (select to_jsonb(x) from candidate x),
    'reported', (select to_jsonb(r) from reported r),
    'lists', coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('rows', coalesce(r.list, '[]')) order by t.giver, t.money)
      from totals t left join rows r using (giver, money)), '[]')
  )
  from committee c
$$;
comment on function public.donor_funding(text, smallint) is
  'Who funded one committee: individuals at $1,000 or more by name, everyone else by employer, organizations and committees, with contributions, earmarked contributions and transfers in as separate lists. Null cycle = career.';
revoke all on function public.donor_funding(text, smallint) from public;
grant execute on function public.donor_funding(text, smallint) to anon, authenticated, service_role;
