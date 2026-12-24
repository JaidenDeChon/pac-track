-- Admin sign-in and review screens (docs/PLAN.md, Roles and Tag pipeline).
--
-- What this adds:
-- * review_decisions: an append-only log of what was decided on suggestions,
--   records under review and reports of a bad merge. Donor matches and
--   positions already have their own history (donor_match_events,
--   review_events); admin_activity reads all three.
-- * Triggers that record who decided from the signed-in account, never from
--   what the caller sends.
-- * admin_* functions the review screens call: one per queue, admin_decide for
--   every decision, admin_session to say who is signed in.
-- * Tighter grants. Supabase grants every new table and view in public to anon
--   and authenticated in full. The tables from earlier migrations that did not
--   revoke that first are put back to the access those migrations describe.
--
-- Access: every admin_* function runs as the caller (security invoker), so the
-- tables' row-level security applies to it, and checks public.is_admin() first.
-- Only authenticated may execute them; anon may not.

-- Grants -------------------------------------------------------------------------

revoke all on
  public.link_doubts, public.donor_matches, public.donor_canonical, public.donor_match_events,
  public.donor_match_reports, public.zcta_districts, public.district_plan_changes,
  public.donor_entities, public.recipient_donor_entity_totals, public.donor_match_review, public.ingest_freshness
from anon, authenticated;

grant select on
  public.donor_canonical, public.zcta_districts, public.district_plan_changes,
  public.donor_entities, public.recipient_donor_entity_totals, public.ingest_freshness
to anon, authenticated;

-- Readers see what is uncertain about a link, not the reviewer's note or account.
grant select (scheme, value, person_id, reason, note, source, as_of, status, reviewed_on) on public.link_doubts to anon;
grant select on public.link_doubts to authenticated;

-- Readers see that two records are shown as one, not the evidence or admin notes.
grant select (id, donor_a, donor_b, confidence, method, status, created_at, updated_at) on public.donor_matches to anon;
grant select on public.donor_matches to authenticated;
grant insert (donor_a, donor_b, status, note), update (status, note) on public.donor_matches to authenticated;

grant select on public.donor_match_events, public.donor_match_review to authenticated;
grant insert (match_id, message, contact_email, page_url) on public.donor_match_reports to anon, authenticated;
grant select, update (status, review_note) on public.donor_match_reports to authenticated;

-- New tables start closed; each migration grants what it means to.
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- Who decided, taken from the signed-in account ----------------------------------

alter table public.suggestions add column if not exists review_note text;
alter table public.link_doubts add column review_note text;
comment on column public.link_doubts.review_note is 'Reviewer''s note when settling the doubt. Admin only.';

-- Column privileges cannot tell an admin from another signed-in account, so
-- signed-in accounts read these tables only as admins. The site itself reads as anon.
drop policy "public read" on public.link_doubts;
create policy "public read" on public.link_doubts for select to anon using (true);
create policy "admin read" on public.link_doubts for select to authenticated using ((select public.is_admin()));
drop policy "public read active" on public.donor_matches;
create policy "public read active" on public.donor_matches for select to anon using (status = 'active');
create policy "admin read" on public.donor_matches for select to authenticated using ((select public.is_admin()));

-- An admin settles these; what a reader or the ingest wrote stays as written.
grant update (status, review_note) on public.link_doubts to authenticated;
revoke update on public.suggestions from authenticated;
grant update (status, review_note) on public.suggestions to authenticated;

create table public.review_decisions (
  id bigint generated always as identity primary key,
  item_kind text not null check (item_kind in ('suggestion', 'link_doubt', 'donor_match_report')),
  -- The item's id. Not a foreign key: the log outlives the item.
  item_key text not null,
  -- What the item was, without a reader's message or contact details.
  item_label text not null,
  from_status text not null,
  to_status text not null,
  note text,
  actor_admin_id uuid references public.admins (user_id) on delete set null,
  -- Kept if the admin is removed.
  actor_name text not null,
  created_at timestamptz not null default now()
);
create index review_decisions_created_idx on public.review_decisions (created_at desc);
create index review_decisions_item_idx on public.review_decisions (item_kind, item_key, created_at);
create index review_events_admin_idx on public.review_events (created_at desc) where actor_kind = 'admin';
create index donor_match_events_admin_idx on public.donor_match_events (created_at desc) where actor_kind = 'admin';
comment on table public.review_decisions is
  'Append-only log of admin decisions on suggestions, records under review and reports of a bad merge. Written by triggers only.';

alter table public.review_decisions enable row level security;
revoke all on public.review_decisions from anon, authenticated;
grant select on public.review_decisions to authenticated;
create policy "admin read" on public.review_decisions for select to authenticated
  using ((select public.is_admin()));

-- The signed-in admin's name. Raises when the account is not an admin.
create function public.acting_admin_name() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_name text;
begin
  select display_name into v_name from public.admins where user_id = (select auth.uid());
  if v_name is null then
    raise exception 'not an admin' using errcode = 'insufficient_privilege';
  end if;
  return v_name;
end
$$;
revoke all on function public.acting_admin_name() from public, anon, authenticated;

create function public.log_review_decision(p_kind text, p_key text, p_label text, p_from text, p_to text, p_note text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.review_decisions (item_kind, item_key, item_label, from_status, to_status, note, actor_admin_id, actor_name)
  values (p_kind, p_key, p_label, p_from, p_to, p_note, (select auth.uid()), public.acting_admin_name())
$$;
revoke all on function public.log_review_decision(text, text, text, text, text, text) from public, anon, authenticated;

create function public.suggestions_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and new.status is distinct from old.status then
    new.reviewed_by := case when new.status = 'new' then null else (select auth.uid()) end;
    new.reviewed_at := case when new.status = 'new' then null else now() end;
    perform public.log_review_decision('suggestion', new.id::text, new.kind, old.status, new.status, new.review_note);
  end if;
  return new;
end
$$;
create trigger suggestions_review before update on public.suggestions
  for each row execute function public.suggestions_review();

create function public.link_doubts_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and new.status is distinct from old.status then
    new.reviewed_by := case when new.status = 'open' then null else (select auth.uid()) end;
    new.reviewed_on := case when new.status = 'open' then null else current_date end;
    perform public.log_review_decision('link_doubt', concat_ws('|', new.scheme, new.value, new.reason),
      concat_ws(' · ', (select full_name from public.people where id = new.person_id), new.value),
      old.status, new.status, new.review_note);
  end if;
  return new;
end
$$;
create trigger link_doubts_review before update on public.link_doubts
  for each row execute function public.link_doubts_review();

create or replace function public.donor_match_reports_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status and (select auth.uid()) is not null then
    new.reviewed_by := case when new.status = 'new' then null else (select auth.uid()) end;
    new.reviewed_at := case when new.status = 'new' then null else now() end;
    perform public.log_review_decision('donor_match_report', new.id::text,
      (select concat_ws(' / ', a.name, b.name) from public.donor_matches m
        join public.donors a on a.id = m.donor_a join public.donors b on b.id = m.donor_b where m.id = new.match_id),
      old.status, new.status, new.review_note);
  end if;
  return new;
end
$$;

-- As before, plus: an admin may put a match they decided back in the queue
-- ('proposed'), which hands it back to the rules.
create or replace function public.donor_matches_before() returns trigger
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
    if tg_op = 'UPDATE' and new.status = 'proposed' and old.status in ('rejected', 'reverted', 'proposed') then
      new.decided_by := null;
      new.decided_at := null;
      return new;
    end if;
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

-- Positions, bill summaries and stated reasons -------------------------------------

alter table public.review_events drop constraint review_events_event_check;
alter table public.review_events add constraint review_events_event_check check (event in (
  'proposed', 'agent_confirmed', 'agent_not_found', 'approved', 'rejected',
  'rechecked', 'source_changed', 'edited', 'retired', 'reopened'
));

-- Decisions reach the history through the trigger below. By hand, an admin may
-- log only what they proposed or edited.
drop policy "admin append" on public.review_events;
create policy "admin append" on public.review_events for insert to authenticated with check (
  (select public.is_admin()) and actor_kind = 'admin' and actor_admin_id = (select auth.uid())
  and event in ('proposed', 'edited')
);

-- The name in the history is the account's own, whatever the caller sends.
create function public.review_events_actor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.actor_kind := 'admin';
    new.actor_admin_id := (select auth.uid());
    new.actor_name := public.acting_admin_name();
  end if;
  return new;
end
$$;
create trigger review_events_actor before insert on public.review_events
  for each row execute function public.review_events_actor();

-- Logs a change of review_status by a signed-in admin. The note comes from
-- admin_decide through a setting that lasts for the transaction.
create function public.log_position_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event text := case new.review_status when 'pending' then 'reopened' else new.review_status end;
begin
  if (select auth.uid()) is null or new.review_status = old.review_status then
    return null;
  end if;
  insert into public.review_events (tag_id, bill_summary_id, stated_reason_id, event, actor_kind, actor_name, notes)
  values (
    case when tg_table_name = 'tags' then new.id end,
    case when tg_table_name = 'bill_summaries' then new.id end,
    case when tg_table_name = 'stated_reasons' then new.id end,
    v_event, 'admin', 'admin', nullif(current_setting('pac.review_note', true), ''));
  return null;
end
$$;
create trigger tags_log_review after update of review_status on public.tags
  for each row execute function public.log_position_review();
create trigger bill_summaries_log_review after update of review_status on public.bill_summaries
  for each row execute function public.log_position_review();
create trigger stated_reasons_log_review after update of review_status on public.stated_reasons
  for each row execute function public.log_position_review();

-- Tags and stated reasons already need an archived copy before approval (table
-- checks). The same for summaries: at least one source, and a copy of each.
create function public.bill_summaries_need_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.review_status = 'approved' and old.review_status <> 'approved' and not coalesce((
    select bool_and(s.snapshot_id is not null) from public.bill_summary_sources s where s.bill_summary_id = new.id
  ), false) then
    raise exception 'a summary needs an archived copy of each source before approval' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger bill_summaries_need_archive before update of review_status on public.bill_summaries
  for each row execute function public.bill_summaries_need_archive();

-- Functions for the review screens -----------------------------------------------

-- Who is signed in, or null for an account that is not an admin.
create function public.admin_session() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('display_name', a.display_name, 'role', a.role)
  from public.admins a where a.user_id = (select auth.uid())
$$;

create function public.require_admin() returns void
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not an admin' using errcode = 'insufficient_privilege';
  end if;
end
$$;

-- What waits in each queue, and since when.
create function public.admin_overview() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'suggestions', (select jsonb_build_object('waiting', count(*), 'oldest', min(created_at))
      from public.suggestions where status = 'new'),
    'records', (select jsonb_build_object('waiting', count(*), 'oldest', min(as_of))
      from public.link_doubts where status = 'open'),
    'matches', (select jsonb_build_object('waiting', count(*), 'oldest', min(created_at))
      from public.donor_matches where status = 'proposed'),
    'reports', (select jsonb_build_object('waiting', count(*), 'oldest', min(created_at))
      from public.donor_match_reports where status = 'new'),
    'positions', (select jsonb_build_object('waiting', count(*), 'oldest', min(x.created_at)) from (
      select created_at from public.tags where review_status = 'pending'
      union all select created_at from public.bill_summaries where review_status = 'pending'
      union all select created_at from public.stated_reasons where review_status = 'pending') x)
  );
end
$$;

-- Suggestions and error reports from readers. Responses from officials and
-- campaigns come first in the queue. The fields of a suggested position (holder,
-- stance, policy, bill, issue) are read by name from the row, because
-- 20261224033000_suggestion_form.sql adds them and may be applied after this.
create function public.admin_suggestions(
  p_decided boolean default false, p_kind text default null, p_newest boolean default false,
  p_limit integer default 25, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with hits as (
      select s.* from public.suggestions s
      where (s.status <> 'new') = p_decided and (p_kind is null or s.kind = p_kind)
    ), page as (
      select h.*, to_jsonb(h) as fields, row_number() over (order by
        not p_decided and h.kind = 'response' desc,
        case when p_newest then coalesce(h.reviewed_at, h.created_at) end desc,
        case when not p_newest then coalesce(h.reviewed_at, h.created_at) end, h.id) as n
      from hits h order by n limit p_limit offset p_offset
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'kind', p.kind, 'page_url', p.page_url, 'source_url', p.source_url, 'message', p.message,
      'contact_email', p.contact_email, 'status', p.status, 'created_at', p.created_at,
      'review_note', p.review_note, 'reviewed_at', p.reviewed_at,
      'reviewed_by', (select a.display_name from public.admins a where a.user_id = p.reviewed_by),
      'holder_name', p.fields ->> 'holder_name',
      'holder_path', coalesce(
        (select '/officials/' || x.slug from public.people x where x.id = (p.fields ->> 'holder_person_id')::uuid),
        (select '/donors/' || c.slug from public.committees c where c.id = (p.fields ->> 'holder_committee_id')::uuid)),
      'stance', p.fields ->> 'stance', 'policy', p.fields ->> 'policy',
      'bill_url', (select b.source_url from public.bills b where b.id = (p.fields ->> 'bill_id')::uuid),
      'issue', (select i.name from public.issues i where i.slug = p.fields ->> 'issue_slug'),
      'issue_other', p.fields ->> 'issue_other'
    ) order by p.n), '[]')) from page p
  );
end
$$;

-- Records under review: doubts about a link between a filing and a person,
-- with the person's other records to compare it with.
create function public.admin_link_doubts(
  p_decided boolean default false, p_reason text default null, p_by_name boolean default true,
  p_limit integer default 25, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with hits as (
      select d.*, p.slug, p.full_name, p.last_name from public.link_doubts d join public.people p on p.id = d.person_id
      where (d.status <> 'open') = p_decided and (p_reason is null or d.reason = p_reason)
    ), page as (
      select h.*, row_number() over (order by
        case when p_by_name then h.last_name end, case when p_by_name then h.full_name end,
        coalesce(h.reviewed_on, h.as_of) desc, h.value, h.reason) as n
      from hits h order by n limit p_limit offset p_offset
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'id', concat_ws('|', d.scheme, d.value, d.reason), 'scheme', d.scheme, 'value', d.value, 'reason', d.reason,
      'note', d.note, 'as_of', d.as_of, 'status', d.status, 'review_note', d.review_note, 'reviewed_on', d.reviewed_on,
      'reviewed_by', (select a.display_name from public.admins a where a.user_id = d.reviewed_by),
      'person', jsonb_build_object('slug', d.slug, 'name', d.full_name),
      'other_ids', coalesce((select jsonb_agg(i.value order by i.value) from public.person_ids i
        where i.person_id = d.person_id and i.scheme = d.scheme and i.value <> d.value), '[]'),
      'terms', coalesce((select jsonb_agg(jsonb_build_object(
          'chamber', t.chamber, 'state', t.state, 'district', t.district, 'party', t.party,
          'start', t.start_date, 'end', t.end_date) order by t.start_date desc)
        from public.terms t where t.person_id = d.person_id), '[]'),
      'candidacies', coalesce((select jsonb_agg(jsonb_build_object(
          'chamber', r.chamber, 'state', r.state, 'district', r.district, 'office_slug', r.office_slug,
          'year', r.year, 'party', c.party) order by r.year desc, r.office_slug)
        from public.candidacies c join public.races r on r.id = c.race_id where c.person_id = d.person_id), '[]')
    ) order by d.n), '[]')) from page d
  );
end
$$;

-- One donor record of a pair: what was filed, and what it gave. Each kind of
-- money is its own amount with its own count.
create function public.admin_donor_record(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'name', d.name, 'employer', d.employer, 'occupation', d.occupation, 'city', d.city, 'state', d.state,
    'aliases', coalesce((select jsonb_agg(distinct jsonb_build_object('name', x.raw_name, 'employer', x.raw_employer, 'city', x.raw_city))
      from public.donor_aliases x where x.donor_id = d.id), '[]'),
    'giving', (select jsonb_build_object(
        'direct', sum(t.direct), 'direct_count', sum(t.direct_count),
        'earmarked', sum(t.earmarked), 'earmarked_count', sum(t.earmarked_count),
        'jfc', sum(t.jfc), 'jfc_count', sum(t.jfc_count),
        'recipients', count(distinct t.person_id), 'first_on', min(t.first_on), 'last_on', max(t.last_on),
        'as_of', max(t.as_of),
        'filing_id', (array_agg(t.source_filing_id order by t.as_of desc, t.last_on desc nulls last))[1])
      from public.recipient_donor_totals t where t.donor_id = d.id having count(*) > 0))
  from public.donors d where d.id = p_id
$$;

-- Donor matches. p_view: proposed (waiting), reported (a reader says the merge is
-- wrong), merged, or decided (kept apart or undone by an admin).
create function public.admin_donor_matches(
  p_view text default 'proposed', p_state text default null, p_query text default null,
  p_newest boolean default false, p_limit integer default 25, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with hits as (
      select m.* from public.donor_matches m
      join public.donors a on a.id = m.donor_a join public.donors b on b.id = m.donor_b
      where case p_view
          when 'proposed' then m.status = 'proposed'
          when 'reported' then exists (select 1 from public.donor_match_reports r where r.match_id = m.id and r.status = 'new')
          when 'merged' then m.status = 'active'
          when 'decided' then m.status in ('rejected', 'reverted') and m.decided_at is not null
          else false end
        and (p_state is null or a.state = p_state)
        and (p_query is null or a.name ilike '%' || public.like_escape(p_query) || '%'
          or b.name ilike '%' || public.like_escape(p_query) || '%')
    ), page as (
      select h.*, row_number() over (order by
        case when p_newest then coalesce(h.decided_at, h.created_at) end desc, h.confidence desc, h.id) as n
      from hits h order by n limit p_limit offset p_offset
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'status', m.status, 'method', m.method, 'confidence', m.confidence, 'evidence', m.evidence,
      'created_at', m.created_at, 'review_note', m.note, 'reviewed_at', m.decided_at,
      'reviewed_by', (select a.display_name from public.admins a where a.user_id = m.decided_by),
      'a', public.admin_donor_record(m.donor_a), 'b', public.admin_donor_record(m.donor_b),
      'reports', coalesce((select jsonb_agg(jsonb_build_object(
          'id', r.id, 'message', r.message, 'contact_email', r.contact_email, 'page_url', r.page_url, 'created_at', r.created_at)
          order by r.created_at)
        from public.donor_match_reports r where r.match_id = m.id and r.status = 'new'), '[]')
    ) order by m.n), '[]')) from page m
  );
end
$$;

-- Positions (tags), bill summaries and stated reasons, in one shape.
create function public.admin_positions(
  p_decided boolean default false, p_kind text default null, p_issue text default null, p_newest boolean default false,
  p_limit integer default 25, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with items as (
      select 'tag' as kind, t.id, t.created_at, t.updated_at, t.review_status, t.bill_id, t.issue_slug::text as issue_slug
      from public.tags t
      union all
      select 'bill_summary', s.id, s.created_at, s.updated_at, s.review_status, s.bill_id, null from public.bill_summaries s
      union all
      select 'stated_reason', r.id, r.created_at, r.updated_at, r.review_status, r.bill_id, null from public.stated_reasons r
    ), hits as (
      select i.* from items i
      where (i.review_status <> 'pending') = p_decided and (p_kind is null or i.kind = p_kind)
        and (p_issue is null or i.issue_slug = p_issue
          or exists (select 1 from public.bill_issues b where b.bill_id = i.bill_id and b.issue_slug = p_issue))
    ), page as (
      select h.*, row_number() over (order by
        case when p_newest then case when p_decided then h.updated_at else h.created_at end end desc,
        case when not p_newest then case when p_decided then h.updated_at else h.created_at end end, h.id) as n
      from hits h order by n limit p_limit offset p_offset
    ), sourced as (
      select p.id, t.evidence_source_id as source_id, t.evidence_snapshot_id as snapshot_id
      from page p join public.tags t on p.kind = 'tag' and t.id = p.id
      union all
      select p.id, x.source_id, x.snapshot_id
      from page p join public.bill_summary_sources x on p.kind = 'bill_summary' and x.bill_summary_id = p.id
      union all
      select p.id, r.source_id, r.snapshot_id
      from page p join public.stated_reasons r on p.kind = 'stated_reason' and r.id = p.id
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'kind', p.kind, 'id', p.id, 'created_at', p.created_at, 'status', p.review_status,
      'issue', (select i.name from public.issues i where i.slug = p.issue_slug),
      'bill', (select jsonb_build_object('title', coalesce(b.short_title, b.title), 'type', b.bill_type, 'number', b.number, 'source_url', b.source_url)
        from public.bills b where b.id = p.bill_id),
      'holder', case p.kind
        when 'tag' then coalesce(
          (select jsonb_build_object('name', c.name, 'path', '/donors/' || c.slug) from public.committees c where c.id = t.holder_committee_id),
          (select jsonb_build_object('name', x.full_name, 'path', '/officials/' || x.slug) from public.people x where x.id = t.holder_person_id),
          (select jsonb_build_object('name', d.name, 'path', null) from public.donors d where d.id = t.holder_donor_id))
        when 'stated_reason' then
          (select jsonb_build_object('name', x.full_name, 'path', '/officials/' || x.slug) from public.people x where x.id = r.person_id)
        end,
      'stance', t.stance, 'policy', t.policy, 'excerpt', t.evidence_excerpt, 'locator', t.evidence_locator,
      'evidence_date', coalesce(t.evidence_date, r.said_on), 'verification_status', t.verification_status, 'last_verified_at', t.last_verified_at,
      'does_line', s.does_line, 'cost_line', s.cost_line, 'quote', r.quote,
      'sources', coalesce((select jsonb_agg(jsonb_build_object(
          'url', o.url, 'kind', o.kind, 'publisher', o.publisher, 'title', o.title, 'archived_at', n.fetched_at) order by o.url)
        from sourced y join public.sources o on o.id = y.source_id
        left join public.source_snapshots n on n.id = y.snapshot_id where y.id = p.id), '[]'),
      'can_approve', coalesce((select bool_and(y.snapshot_id is not null) from sourced y where y.id = p.id), false),
      'history', coalesce((select jsonb_agg(jsonb_build_object(
          'event', e.event, 'actor_kind', e.actor_kind, 'actor_name', e.actor_name, 'notes', e.notes, 'created_at', e.created_at) order by e.id)
        from public.review_events e where p.id in (e.tag_id, e.bill_summary_id, e.stated_reason_id)), '[]')
    ) order by p.n), '[]'))
    from page p
    left join public.tags t on p.kind = 'tag' and t.id = p.id
    left join public.bill_summaries s on p.kind = 'bill_summary' and s.id = p.id
    left join public.stated_reasons r on p.kind = 'stated_reason' and r.id = p.id
  );
end
$$;

-- Every decision an admin made, newest first.
create function public.admin_activity(
  p_queue text default null, p_oldest boolean default false, p_limit integer default 25, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with items as (
      select case item_kind when 'suggestion' then 'suggestions' when 'link_doubt' then 'records' else 'reports' end as queue,
        id, item_label as label, from_status, to_status, note, actor_name, created_at
      from public.review_decisions
      union all
      select 'matches', e.id, concat_ws(' / ', a.name, b.name), e.from_status, e.to_status, null, e.actor_name, e.created_at
      from public.donor_match_events e join public.donor_matches m on m.id = e.match_id
      join public.donors a on a.id = m.donor_a join public.donors b on b.id = m.donor_b
      where e.actor_kind = 'admin'
      union all
      select 'positions', e.id,
        coalesce(
          (select concat_ws(' ', coalesce(c.name, x.full_name, d.name), t.stance, coalesce(t.policy, l.short_title, l.title))
            from public.tags t left join public.committees c on c.id = t.holder_committee_id
            left join public.people x on x.id = t.holder_person_id left join public.donors d on d.id = t.holder_donor_id
            left join public.bills l on l.id = t.bill_id where t.id = e.tag_id),
          (select 'Summary of ' || coalesce(l.short_title, l.title) from public.bill_summaries s
            join public.bills l on l.id = s.bill_id where s.id = e.bill_summary_id),
          (select 'Stated reason, ' || x.full_name from public.stated_reasons r
            join public.people x on x.id = r.person_id where r.id = e.stated_reason_id)),
        null, e.event, e.notes, e.actor_name, e.created_at
      from public.review_events e where e.actor_kind = 'admin'
    ), hits as (
      select * from items where p_queue is null or queue = p_queue
    ), page as (
      select h.*, row_number() over (order by
        case when p_oldest then h.created_at end, case when not p_oldest then h.created_at end desc, h.queue, h.id desc) as n
      from hits h order by n limit p_limit offset p_offset
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'queue', p.queue, 'id', p.id, 'label', p.label, 'from', p.from_status, 'to', p.to_status, 'note', p.note,
      'actor', p.actor_name, 'created_at', p.created_at) order by p.n), '[]')) from page p
  );
end
$$;

-- Decisions an admin can make on an item, by queue and current status. Each one
-- can be taken back. shared/utils/admin.ts lists the same moves for the buttons.
create function public.review_move_allowed(p_queue text, p_from text, p_to text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_queue
    when 'suggestions' then (p_from = 'new' and p_to in ('accepted', 'declined', 'duplicate'))
      or (p_from in ('accepted', 'declined', 'duplicate') and p_to = 'new')
    when 'records' then (p_from = 'open' and p_to in ('confirmed', 'wrong')) or (p_from in ('confirmed', 'wrong') and p_to = 'open')
    when 'matches' then (p_from = 'proposed' and p_to in ('active', 'rejected')) or (p_from = 'active' and p_to = 'reverted')
      or (p_from in ('rejected', 'reverted') and p_to in ('proposed', 'active'))
    -- A report is accepted by undoing its merge.
    when 'reports' then (p_from = 'new' and p_to in ('declined', 'duplicate')) or (p_from in ('declined', 'duplicate') and p_to = 'new')
    when 'tag' then (p_from = 'pending' and p_to in ('approved', 'rejected')) or (p_from = 'approved' and p_to = 'retired')
      or (p_from in ('rejected', 'retired') and p_to = 'pending')
    when 'bill_summary' then public.review_move_allowed('tag', p_from, p_to)
    when 'stated_reason' then public.review_move_allowed('tag', p_from, p_to)
    else false end
$$;

-- Makes one decision. p_from is the status the admin was looking at: when
-- someone else decided first, nothing changes and the answer is 409 (PostgREST
-- turns SQLSTATE PT409 into that status). The triggers above log who decided.
create function public.admin_decide(p_queue text, p_id text, p_from text, p_to text, p_note text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_note text := nullif(btrim(p_note), '');
  v_max_note constant integer := 2000;
  v_key text[];
  v_count integer;
begin
  perform public.require_admin();
  if not coalesce(public.review_move_allowed(p_queue, p_from, p_to), false) then
    raise exception 'cannot change % from % to %', p_queue, p_from, p_to using errcode = 'check_violation';
  end if;
  if length(v_note) > v_max_note then
    raise exception 'a note can have up to % characters', v_max_note using errcode = 'check_violation';
  end if;

  case p_queue
    when 'suggestions' then
      update public.suggestions set status = p_to, review_note = v_note where id = p_id::uuid and status = p_from;
    when 'records' then
      v_key := string_to_array(p_id, '|');
      update public.link_doubts set status = p_to, review_note = v_note
      where scheme = v_key[1] and value = v_key[2] and reason = v_key[3] and status = p_from;
    when 'matches' then
      update public.donor_matches set status = p_to, note = v_note where id = p_id::bigint and status = p_from;
    when 'reports' then
      update public.donor_match_reports set status = p_to, review_note = v_note where id = p_id::uuid and status = p_from;
    else
      perform set_config('pac.review_note', coalesce(v_note, ''), true);
      if p_queue = 'tag' then
        update public.tags set review_status = p_to where id = p_id::uuid and review_status = p_from;
      elsif p_queue = 'bill_summary' then
        update public.bill_summaries set review_status = p_to where id = p_id::uuid and review_status = p_from;
      else
        update public.stated_reasons set review_status = p_to where id = p_id::uuid and review_status = p_from;
      end if;
  end case;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'already decided' using errcode = 'PT409';
  end if;
  return jsonb_build_object('status', p_to);
end
$$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and (p.proname like 'admin\_%' or p.proname in ('require_admin', 'review_move_allowed'))
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;

-- The person's page keeps a filing marked wrong in "Records under review" ----------
-- A reviewer's "wrong" does not move the filing's money by itself, so the page
-- goes on saying which filing is in question until the ingest separates it.
-- Otherwise the function is as in 20261221010000_official_record.sql.
create or replace function public.official_record(p_slug text, p_cycle smallint default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_person public.people;
  v_redirect text;
  -- Rows to show per list. The lists are ranked by one kind of money at a time.
  v_top constant integer := 100;
  v_result jsonb;
begin
  select * into v_person from public.people where slug = p_slug;

  if v_person.id is null then
    -- FEC candidate IDs and Bioguide IDs redirect to the slug.
    select p.slug into v_redirect
    from public.person_ids i join public.people p on p.id = i.person_id
    where i.scheme in ('fec_candidate', 'bioguide') and i.value = upper(p_slug)
    limit 1;
    if v_redirect is not null then
      return jsonb_build_object('redirect', v_redirect);
    end if;
    return null;
  end if;

  with
  terms as (
    select jsonb_agg(jsonb_build_object(
      'jurisdiction', t.jurisdiction, 'chamber', t.chamber, 'state', t.state,
      'district', t.district, 'party', t.party, 'caucus', t.caucus,
      'start', t.start_date, 'end', t.end_date, 'website', t.website
    ) order by t.start_date desc) as list
    from public.terms t where t.person_id = v_person.id
  ),
  candidacies as (
    select jsonb_agg(jsonb_build_object(
      'year', r.year, 'jurisdiction', r.jurisdiction, 'state', r.state,
      'chamber', r.chamber, 'district', r.district, 'office_slug', r.office_slug,
      'election_type', r.election_type, 'election_date', r.election_date,
      'party', c.party, 'status', c.status, 'on_ballot', c.on_ballot,
      'withdrew_on', c.withdrew_on, 'result', c.result
    ) order by r.year desc, r.office_slug) as list
    from public.candidacies c join public.races r on r.id = c.race_id
    where c.person_id = v_person.id
  ),
  ids as (
    select jsonb_agg(jsonb_build_object('scheme', i.scheme, 'value', i.value) order by i.scheme, i.value) as list
    from public.person_ids i where i.person_id = v_person.id
  ),
  doubts as (
    select jsonb_agg(jsonb_build_object(
      'scheme', d.scheme, 'value', d.value, 'reason', d.reason, 'note', d.note,
      'status', d.status, 'as_of', d.as_of
    ) order by d.value, d.reason) as list
    from public.link_doubts d where d.person_id = v_person.id and d.status in ('open', 'wrong')
  ),
  committees as (
    select jsonb_agg(jsonb_build_object(
      'cycle', cc.cycle, 'designation', cc.designation, 'name', c.name, 'slug', c.slug,
      'fec_id', c.fec_id, 'jurisdiction', c.jurisdiction, 'state_filer_id', c.state_filer_id
    ) order by cc.cycle desc, cc.designation, c.name) as list
    from public.committee_candidates cc join public.committees c on c.id = cc.committee_id
    where cc.person_id = v_person.id and (p_cycle is null or cc.cycle = p_cycle)
  ),
  cycles as (
    select jsonb_agg(distinct t.cycle order by t.cycle desc) as list
    from public.recipient_cycle_totals t where t.person_id = v_person.id
  ),
  jurisdictions as (
    select distinct t.jurisdiction from public.recipient_cycle_totals t
    where t.person_id = v_person.id and (p_cycle is null or t.cycle = p_cycle)
  ),
  money as (
    select jsonb_agg(public.official_record_money(v_person.id, j.jurisdiction, p_cycle, v_top)
      order by j.jurisdiction = 'us' desc, j.jurisdiction) as list
    from jurisdictions j
  ),
  summaries as (
    select jsonb_agg(jsonb_build_object(
      'cycle', s.cycle, 'fec_candidate_id', s.fec_candidate_id, 'coverage_end_on', s.coverage_end_on,
      'receipts', s.receipts, 'individual_contributions', s.individual_contributions,
      'committee_contributions', s.committee_contributions, 'party_contributions', s.party_contributions,
      'candidate_contributions', s.candidate_contributions, 'candidate_loans', s.candidate_loans,
      'other_loans', s.other_loans, 'transfers_from_authorized', s.transfers_from_authorized,
      'individual_refunds', s.individual_refunds, 'committee_refunds', s.committee_refunds,
      'disbursements', s.disbursements, 'cash_start', s.cash_start, 'cash_end', s.cash_end,
      'debts', s.debts, 'as_of', s.as_of, 'source_file', s.source_file
    ) order by s.cycle desc, s.fec_candidate_id) as list
    from public.fec_candidate_summaries s
    where s.person_id = v_person.id and (p_cycle is null or s.cycle = p_cycle)
  )
  select jsonb_build_object(
    'person', jsonb_build_object(
      'slug', v_person.slug, 'full_name', v_person.full_name, 'first_name', v_person.first_name,
      'last_name', v_person.last_name, 'suffix', v_person.suffix, 'nickname', v_person.nickname,
      'photo_path', v_person.photo_path, 'photo_credit', v_person.photo_credit,
      'photo_source_url', v_person.photo_source_url
    ),
    'cycle', p_cycle,
    'cycles', coalesce((select list from cycles), '[]'),
    'terms', coalesce((select list from terms), '[]'),
    'candidacies', coalesce((select list from candidacies), '[]'),
    'ids', coalesce((select list from ids), '[]'),
    'doubts', coalesce((select list from doubts), '[]'),
    'committees', coalesce((select list from committees), '[]'),
    'summaries', coalesce((select list from summaries), '[]'),
    'money', coalesce((select list from money), '[]')
  ) into v_result;

  return v_result;
end
$$;
