-- Donor entity resolution (docs/PLAN.md, Path to launch step 6).
--
-- The FEC and Arizona jobs key individual donors exactly, on normalized name
-- and ZIP5 (ingest/lib/donor-key.ts). This step joins donor records that are
-- the same person under different keys ("SMITH, JOHN" in two ZIP codes,
-- "SMITH, J" and "SMITH, JOHN A") without changing any money row:
--
-- * donor_matches holds one row per judged pair of donor records, with a
--   confidence score, how it was made and its status. A pair is stored once,
--   donor_a < donor_b.
-- * donor_canonical maps every record in a group of actively matched records
--   to the group's canonical record (the oldest). Derived from donor_matches;
--   never written by hand.
-- * recipient_donor_entity_totals reads recipient_donor_totals through that
--   map, so a page shows one donor per person. Each kind of money keeps its
--   own column; nothing here adds direct, earmarked and JFC money together.
--
-- Reversible: a merge is undone by setting the match's status to 'reverted'
-- (or 'rejected' for a proposal); donor_canonical is rebuilt for the group at
-- once and no money row moves. Auditable: every change of status or score is
-- appended to donor_match_events, with the admin's name when an admin made it.
--
-- Only donor records that already exist are matched. A record exists only
-- once its key reached the $1,000 naming threshold for some recipient, so a
-- merge never names anyone; gifts below the threshold stay in employer totals.
-- When a record is removed because it fell below the threshold, its matches
-- and their history are removed with it, so no such name stays behind.
--
-- Status
--   proposed   the rules scored the pair between the review and auto-merge
--              thresholds, or a group check held it back; waits for an admin
--   active     merged: by the rules (method 'rule') or by an admin
--   rejected   an admin decided the records are different people
--   reverted   was active and was undone, by an admin or because the rules
--              no longer support it
--   withdrawn  a proposal the rules no longer support
-- decided_by is set when an admin changes a match. The ingest never changes
-- the status of a match an admin decided, so a rejected pair is not merged
-- again and a confirmed one is not undone.

create table public.donor_matches (
  id bigint generated always as identity primary key,
  donor_a uuid not null references public.donors (id) on delete cascade,
  donor_b uuid not null references public.donors (id) on delete cascade,
  confidence numeric(4, 3) not null check (confidence between 0 and 1),
  method text not null check (method in ('rule', 'admin')),
  status text not null check (status in ('proposed', 'active', 'rejected', 'reverted', 'withdrawn')),
  -- What the score is made of, for review. Admin only: it can name alias
  -- spellings, which are not public.
  evidence jsonb not null default '{}',
  -- Admin's note when deciding, admin only.
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_by uuid references public.admins (user_id) on delete set null,
  decided_at timestamptz,
  check (donor_a < donor_b),
  unique (donor_a, donor_b)
);
create index donor_matches_b_idx on public.donor_matches (donor_b);
create index donor_matches_active_idx on public.donor_matches (donor_a, donor_b) where status = 'active';
create index donor_matches_proposed_idx on public.donor_matches (confidence desc) where status = 'proposed';

comment on table public.donor_matches is
  'Pairs of donor records judged to be the same donor, with a confidence score. Active pairs are merged on pages through donor_canonical.';
comment on column public.donor_matches.confidence is
  'Score from the matching rules (ingest/lib/donor-match.ts), 0 to 1. A match an admin made has 1.';

create table public.donor_canonical (
  donor_id uuid primary key references public.donors (id) on delete cascade,
  canonical_id uuid not null references public.donors (id) on delete cascade,
  check (donor_id <> canonical_id)
);
create index donor_canonical_canonical_idx on public.donor_canonical (canonical_id);
comment on table public.donor_canonical is
  'Each donor record merged into another, and the record it is shown as. Records not listed stand alone. Rebuilt from active donor_matches.';

create table public.donor_match_events (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.donor_matches (id) on delete cascade,
  event text not null check (event in (
    'proposed', 'activated', 'confirmed', 'rejected', 'reverted', 'withdrawn', 'rescored', 'reported'
  )),
  from_status text,
  to_status text,
  confidence numeric(4, 3),
  actor_kind text not null check (actor_kind in ('system', 'admin', 'public')),
  actor_admin_id uuid references public.admins (user_id) on delete set null,
  -- Kept if the admin is removed.
  actor_name text,
  created_at timestamptz not null default now(),
  check (actor_kind <> 'admin' or actor_name is not null)
);
create index donor_match_events_match_idx on public.donor_match_events (match_id, created_at);
comment on table public.donor_match_events is 'Append-only history of every donor match: proposals, merges, admin decisions, score changes and reports.';

-- "Report a bad merge": anyone can report an active match without signing in.
create table public.donor_match_reports (
  id uuid primary key default gen_random_uuid(),
  match_id bigint not null references public.donor_matches (id) on delete cascade,
  message text not null check (length(btrim(message)) between 1 and 2000),
  -- Optional, never public, used only to follow up on this report.
  contact_email text check (contact_email is null or (length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  page_url text check (page_url is null or (length(page_url) <= 2000 and page_url ~ '^https?://')),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined', 'duplicate')),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.admins (user_id) on delete set null
);
create index donor_match_reports_status_idx on public.donor_match_reports (status, created_at);
create index donor_match_reports_match_idx on public.donor_match_reports (match_id);
comment on table public.donor_match_reports is
  'Readers'' reports that two merged donor records are different people. Admins review them; undoing the match accepts open reports on it.';

-- Canonical map ----------------------------------------------------------------

-- Rebuilds donor_canonical for the groups that contain `ids`, or for every
-- group when `ids` is null. A group is a connected set of active matches; its
-- canonical record is the oldest (created_at, then id).
create function public.refresh_donor_canonical(ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  create temp table if not exists donor_groups (donor_id uuid primary key, rank bigint not null, label bigint not null)
    on commit drop;
  truncate pg_temp.donor_groups;

  with recursive edges as (
    select donor_a as a, donor_b as b from public.donor_matches where status = 'active'
    union all
    select donor_b, donor_a from public.donor_matches where status = 'active'
  ), reach (id) as (
    select unnest(ids)
    union
    select e.b from reach r join edges e on e.a = r.id
  ), nodes as (
    select id from reach where ids is not null
    union
    select a from edges where ids is null
  )
  insert into pg_temp.donor_groups (donor_id, rank, label)
  select d.id, row_number() over (order by d.created_at, d.id), 0
  from public.donors d join nodes n on n.id = d.id;
  update pg_temp.donor_groups set label = rank;

  -- Every record takes the smallest label among its neighbours until none changes.
  loop
    with edges as (
      select donor_a as a, donor_b as b from public.donor_matches where status = 'active'
      union all
      select donor_b, donor_a from public.donor_matches where status = 'active'
    ), m as (
      select g.donor_id, min(n.label) as label
      from pg_temp.donor_groups g
      join edges e on e.a = g.donor_id
      join pg_temp.donor_groups n on n.donor_id = e.b
      group by g.donor_id
    )
    update pg_temp.donor_groups g set label = m.label from m
    where m.donor_id = g.donor_id and m.label < g.label;
    get diagnostics changed = row_count;
    exit when changed = 0;
  end loop;

  if ids is null then
    delete from public.donor_canonical;
  else
    delete from public.donor_canonical c
    where c.donor_id in (select donor_id from pg_temp.donor_groups)
       or c.canonical_id in (select donor_id from pg_temp.donor_groups)
       or c.donor_id = any(ids) or c.canonical_id = any(ids);
  end if;
  insert into public.donor_canonical (donor_id, canonical_id)
  select g.donor_id, r.donor_id
  from pg_temp.donor_groups g
  join pg_temp.donor_groups r on r.rank = g.label
  where g.donor_id <> r.donor_id;
end
$$;
revoke execute on function public.refresh_donor_canonical(uuid[]) from public, anon, authenticated;

-- Triggers -----------------------------------------------------------------------

-- Admin changes: keep the pair ordered, record who decided, and allow only the
-- statuses an admin decides. The ingest (no signed-in user) sets these itself.
create function public.donor_matches_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
begin
  if new.donor_a > new.donor_b then
    a := new.donor_a;
    new.donor_a := new.donor_b;
    new.donor_b := a;
  end if;
  new.updated_at := now();
  if (select auth.uid()) is not null then
    if new.status not in ('active', 'rejected', 'reverted') then
      raise exception 'admins set a donor match to active, rejected or reverted, got %', new.status
        using errcode = 'check_violation';
    end if;
    if tg_op = 'INSERT' then
      new.method := 'admin';
      new.confidence := 1;
      new.evidence := '{}';
    end if;
    new.decided_by := (select auth.uid());
    new.decided_at := now();
  end if;
  return new;
end
$$;
create trigger donor_matches_before before insert or update on public.donor_matches
  for each row execute function public.donor_matches_before();

create function public.donor_matches_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  kind text;
  name text;
  ev text;
begin
  if tg_op <> 'DELETE' then
    kind := case when uid is null then 'system' else 'admin' end;
    if uid is not null then
      select display_name into name from public.admins where user_id = uid;
      name := coalesce(name, 'admin');
    end if;
    if tg_op = 'INSERT' or new.status is distinct from old.status then
      ev := case new.status
        when 'active' then case when uid is null then 'activated' else 'confirmed' end
        else new.status end;
    elsif new.confidence is distinct from old.confidence then
      ev := 'rescored';
    end if;
    if ev is not null then
      insert into public.donor_match_events (match_id, event, from_status, to_status, confidence, actor_kind, actor_admin_id, actor_name)
      values (new.id, ev, case when tg_op = 'UPDATE' then old.status end, new.status, new.confidence, kind, uid, name);
    end if;
    -- Undoing a match settles the open reports on it.
    if tg_op = 'UPDATE' and old.status = 'active' and new.status <> 'active' then
      update public.donor_match_reports set status = 'accepted', reviewed_at = now(), reviewed_by = uid
      where match_id = new.id and status = 'new';
    end if;
  end if;

  -- The ingest sets pac.bulk_donor_matches and rebuilds the map once at the end.
  if coalesce(current_setting('pac.bulk_donor_matches', true), '') <> 'on'
    and ((tg_op <> 'INSERT' and old.status = 'active') or (tg_op <> 'DELETE' and new.status = 'active')) then
    perform public.refresh_donor_canonical(case
      when tg_op = 'DELETE' then array[old.donor_a, old.donor_b]
      when tg_op = 'INSERT' then array[new.donor_a, new.donor_b]
      else array[old.donor_a, old.donor_b, new.donor_a, new.donor_b] end);
  end if;
  return null;
end
$$;
create trigger donor_matches_after after insert or update or delete on public.donor_matches
  for each row execute function public.donor_matches_after();

create function public.donor_match_reports_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status and (select auth.uid()) is not null then
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end
$$;
create trigger donor_match_reports_before before update on public.donor_match_reports
  for each row execute function public.donor_match_reports_before();

create function public.donor_match_reports_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.donor_match_events (match_id, event, to_status, actor_kind)
  select new.match_id, 'reported', m.status, 'public' from public.donor_matches m where m.id = new.match_id;
  return null;
end
$$;
create trigger donor_match_reports_after after insert on public.donor_match_reports
  for each row execute function public.donor_match_reports_after();

-- Views ------------------------------------------------------------------------

-- Every donor record and the record it is shown as (itself when not merged).
-- Pages use it to redirect a merged record's slug to the canonical one.
create view public.donor_entities with (security_invoker = true) as
select d.id as donor_id, coalesce(c.canonical_id, d.id) as entity_id
from public.donors d
left join public.donor_canonical c on c.donor_id = d.id;
comment on view public.donor_entities is 'Each donor record and the canonical record it is shown as (itself when not merged).';

-- recipient_donor_totals with merged records combined, one row per recipient,
-- canonical donor, cycle and jurisdiction. Each kind keeps its own column. The
-- data date and filing are those of the newest row combined; a cycle's rows
-- for one jurisdiction all come from one ingest run.
create view public.recipient_donor_entity_totals with (security_invoker = true) as
select t.person_id, coalesce(c.canonical_id, t.donor_id) as donor_id, t.cycle, t.jurisdiction,
  sum(t.direct)::numeric(14, 2) as direct, sum(t.direct_count)::integer as direct_count,
  sum(t.earmarked)::numeric(14, 2) as earmarked, sum(t.earmarked_count)::integer as earmarked_count,
  sum(t.jfc)::numeric(14, 2) as jfc, sum(t.jfc_count)::integer as jfc_count,
  min(t.first_on) as first_on, max(t.last_on) as last_on, max(t.as_of) as as_of,
  (array_agg(t.source_filing_id order by length(t.source_filing_id) desc, t.source_filing_id desc))[1] as source_filing_id,
  count(*)::integer as records,
  array_agg(t.donor_id order by t.donor_id) as record_ids
from public.recipient_donor_totals t
left join public.donor_canonical c on c.donor_id = t.donor_id
group by t.person_id, coalesce(c.canonical_id, t.donor_id), t.cycle, t.jurisdiction;
comment on view public.recipient_donor_entity_totals is
  'recipient_donor_totals with merged donor records combined under the canonical record. Direct, earmarked and JFC money stay in separate columns. records: how many donor records were combined.';

-- The admin review queue: proposals with both records side by side.
create view public.donor_match_review with (security_invoker = true) as
select m.id, m.confidence, m.evidence, m.created_at,
  a.id as a_id, a.slug as a_slug, a.name as a_name, a.employer as a_employer, a.occupation as a_occupation, a.city as a_city, a.state as a_state,
  b.id as b_id, b.slug as b_slug, b.name as b_name, b.employer as b_employer, b.occupation as b_occupation, b.city as b_city, b.state as b_state,
  (select count(*)::integer from public.donor_match_reports r where r.match_id = m.id and r.status = 'new') as open_reports
from public.donor_matches m
join public.donors a on a.id = m.donor_a
join public.donors b on b.id = m.donor_b
where m.status = 'proposed';
comment on view public.donor_match_review is 'Admin review queue: proposed donor matches, highest confidence first by index.';

-- Access -----------------------------------------------------------------------

alter table public.donor_matches enable row level security;
alter table public.donor_canonical enable row level security;
alter table public.donor_match_events enable row level security;
alter table public.donor_match_reports enable row level security;

-- Readers see active matches (that two records are shown as one, the score and
-- how it was made), not the evidence or admin notes.
grant select (id, donor_a, donor_b, confidence, method, status, created_at, updated_at)
  on public.donor_matches to anon, authenticated;
grant select (evidence, note, decided_by, decided_at) on public.donor_matches to authenticated;
create policy "public read active" on public.donor_matches for select to anon, authenticated
  using (status = 'active' or (select public.is_admin()));
-- Admins merge by hand, confirm, reject and undo; scores and evidence are the ingest's.
grant insert (donor_a, donor_b, status, note), update (status, note) on public.donor_matches to authenticated;
create policy "admin insert" on public.donor_matches for insert to authenticated
  with check ((select public.is_admin()));
create policy "admin update" on public.donor_matches for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.donor_canonical to anon, authenticated;
create policy "public read" on public.donor_canonical for select to anon, authenticated using (true);

grant select on public.donor_match_events to authenticated;
create policy "admin read" on public.donor_match_events for select to authenticated
  using ((select public.is_admin()));

-- Anyone may report an active match; only the report's own fields can be set.
grant insert (match_id, message, contact_email, page_url) on public.donor_match_reports to anon, authenticated;
create policy "public report" on public.donor_match_reports for insert to anon, authenticated
  with check (exists (select 1 from public.donor_matches m where m.id = match_id and m.status = 'active'));
grant select, update (status, review_note) on public.donor_match_reports to authenticated;
create policy "admin read" on public.donor_match_reports for select to authenticated
  using ((select public.is_admin()));
create policy "admin update" on public.donor_match_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select on public.donor_entities, public.recipient_donor_entity_totals to anon, authenticated;
grant select on public.donor_match_review to authenticated;

insert into public.ingest_expectations (source, max_run_age_hours, max_data_age_days, note) values
  ('donor-resolution', 36, 10, 'Matches donor records after the contribution jobs; its data date is that of the donor totals it read.');
