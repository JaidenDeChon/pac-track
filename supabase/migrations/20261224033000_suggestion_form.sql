-- The public suggestion form (/suggest).
--
-- * public.suggestions gets the fields a suggested position needs, matching
--   public.tags, so a reviewer can turn one into a pending tag.
-- * public.submit_suggestion is the only way a reader adds a row. Readers have
--   no access to the table itself, so they cannot read any report back.
-- * public.suggestion_settings holds the form's limits and the retention period
--   for contact emails, one row, changed with an update rather than a release.

-- What a suggestion holds -------------------------------------------------------

alter table public.suggestions
  drop constraint suggestions_kind_check,
  add constraint suggestions_kind_check check (kind in (
    'tag',          -- a position to add
    'error',        -- something on a page is wrong
    'bad_merge',    -- donor records of different people shown as one
    'wrong_person', -- a filing or record linked to the wrong person
    'logo',         -- a committee asks for its logo to be removed
    'response'      -- an official or campaign responds to a position, summary or quote
  )),
  -- For a position the message is optional: where in the source it is stated.
  alter column message drop not null,
  add column holder_name text check (length(btrim(holder_name)) between 1 and 200),
  add column holder_person_id uuid references public.people (id) on delete set null,
  add column holder_committee_id uuid references public.committees (id) on delete set null,
  add column holder_donor_id uuid references public.donors (id) on delete set null,
  add column stance text check (stance in ('supports', 'opposes')),
  add column policy text check (length(btrim(policy)) between 1 and 500),
  add column bill_id uuid references public.bills (id) on delete set null,
  add column issue_slug public.slug references public.issues (slug),
  add column issue_other text check (length(btrim(issue_other)) between 1 and 100),
  add constraint suggestions_message_required check (kind = 'tag' or message is not null),
  add constraint suggestions_position_check check (kind <> 'tag' or (
    holder_name is not null and stance is not null and policy is not null and source_url is not null
  )),
  add constraint suggestions_holder_check check (
    num_nonnulls(holder_person_id, holder_committee_id, holder_donor_id) <= 1
  ),
  add constraint suggestions_issue_check check (issue_slug is null or issue_other is null),
  add constraint suggestions_source_length_check check (length(source_url) <= 2000),
  -- A page on this site as a path, or a full address. '//host' and '/\host' are other sites.
  add constraint suggestions_page_check check (
    length(page_url) <= 2000 and page_url ~ '^(https?://|/([^/\\]|$))'
  ),
  add constraint suggestions_email_check check (
    length(contact_email) <= 254 and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  );

comment on column public.suggestions.holder_name is
  'Who holds the suggested position, as the reader typed or picked it. At most one holder_*_id is set, when they picked a record.';
comment on column public.suggestions.policy is
  'The bill or policy the position is on, as the reader typed or picked it. bill_id is set when they picked a bill.';
comment on column public.suggestions.issue_other is
  'An issue that is not in public.issues, in the reader''s words. A reviewer merges it with a similar issue or adds it.';

-- Settings ------------------------------------------------------------------------

create table public.suggestion_settings (
  id boolean primary key default true check (id),
  -- Saved suggestions allowed per window, from one sender and from everyone.
  rate_window interval not null default '1 hour' check (rate_window > interval '0'),
  sender_limit integer not null default 10 check (sender_limit > 0),
  total_limit integer not null default 200 check (total_limit > 0),
  -- How long after review a contact email is kept. Null: not decided, so none is deleted.
  email_retention interval check (email_retention >= interval '0')
);
insert into public.suggestion_settings default values;
comment on table public.suggestion_settings is
  'One row: the suggestion form''s rate limits and how long contact emails are kept after review.';

-- Counting senders ------------------------------------------------------------------
-- An IP address is never stored. It is hashed with a random salt that is replaced,
-- with every count, when a window ends, so a code cannot be traced to an address or
-- matched between windows. No suggestion points to a code.

create table public.suggestion_window (
  id boolean primary key default true check (id),
  salt text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  started_at timestamptz not null default now()
);
insert into public.suggestion_window default values;

create table public.suggestion_senders (
  code bytea primary key,
  saved integer not null default 0
);

comment on table public.suggestion_window is 'The current rate-limit window and its salt.';
comment on table public.suggestion_senders is 'Suggestions saved per sender code in the current window.';

-- Starts a new window when the current one has ended, and deletes contact emails
-- past their retention. Runs on every submission and after the nightly ingest.
create function public.tidy_suggestions() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.suggestion_settings;
begin
  select * into strict cfg from public.suggestion_settings;
  -- Locks the row, so one submission at a time counts and saves.
  perform 1 from public.suggestion_window for update;
  update public.suggestion_window set salt = default, started_at = now()
    where started_at <= now() - cfg.rate_window;
  if found then
    delete from public.suggestion_senders;
  end if;
  update public.suggestions set contact_email = null
    where contact_email is not null and reviewed_at <= now() - cfg.email_retention;
end
$$;

-- Submitting ------------------------------------------------------------------------

-- Saves one suggestion. p_suggestion holds kind, message, page_url, source_url,
-- contact_email and, for a position, holder_name, holder ({type, slug}, when picked),
-- stance, policy, bill ({jurisdiction, session, slug}, when picked), issue_slug or
-- issue_other. Any other key is ignored. Returns {"status": "saved"}, or
-- {"status": "limited"} when nothing was saved because a limit was reached. The
-- same suggestion sent twice in one window is saved once.
create function public.submit_suggestion(p_suggestion jsonb, p_sender inet default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ipv6_network constant integer := 64; -- one household or office
  s public.suggestions;
  cfg public.suggestion_settings;
  sender_code bytea;
begin
  select * into s from jsonb_populate_record(null::public.suggestions, jsonb_build_object(
    'kind', p_suggestion -> 'kind',
    'message', p_suggestion -> 'message',
    'page_url', p_suggestion -> 'page_url',
    'source_url', p_suggestion -> 'source_url',
    'contact_email', p_suggestion -> 'contact_email'
  ));

  if s.kind = 'tag' then
    s.holder_name := p_suggestion ->> 'holder_name';
    s.stance := p_suggestion ->> 'stance';
    s.policy := p_suggestion ->> 'policy';
    s.issue_slug := p_suggestion ->> 'issue_slug';
    s.issue_other := p_suggestion ->> 'issue_other';
    if p_suggestion #>> '{holder,type}' = 'person' then
      select p.id into s.holder_person_id from public.people p where p.slug = p_suggestion #>> '{holder,slug}';
    elsif p_suggestion #>> '{holder,type}' = 'donor' then
      -- Search links a committee by its donor page; one with no page yet by its own slug.
      select d.committee_id, case when d.committee_id is null then d.id end
        into s.holder_committee_id, s.holder_donor_id
        from public.donors d where d.slug = p_suggestion #>> '{holder,slug}' and d.kind <> 'individual';
      if not found then
        select c.id into s.holder_committee_id from public.committees c where c.slug = p_suggestion #>> '{holder,slug}';
      end if;
    end if;
    select b.id into s.bill_id from public.bills b
      where b.jurisdiction = p_suggestion #>> '{bill,jurisdiction}'
        and b.session = p_suggestion #>> '{bill,session}'
        and b.slug = p_suggestion #>> '{bill,slug}';
  end if;

  perform public.tidy_suggestions();
  select * into strict cfg from public.suggestion_settings;

  if exists (
    select 1 from public.suggestions x, public.suggestion_window w
    where x.created_at >= w.started_at
      and (x.kind, x.message, x.page_url, x.source_url, x.contact_email, x.holder_name, x.stance, x.policy, x.issue_slug, x.issue_other)
        is not distinct from
        (s.kind, s.message, s.page_url, s.source_url, s.contact_email, s.holder_name, s.stance, s.policy, s.issue_slug, s.issue_other)
  ) then
    return jsonb_build_object('status', 'saved');
  end if;

  if (select coalesce(sum(saved), 0) from public.suggestion_senders) >= cfg.total_limit then
    return jsonb_build_object('status', 'limited');
  end if;

  if family(p_sender) = 6 then
    p_sender := network(set_masklen(p_sender, ipv6_network));
  end if;
  select sha256(convert_to(w.salt || coalesce(host(p_sender), ''), 'UTF8')) into strict sender_code
    from public.suggestion_window w;

  insert into public.suggestion_senders as c (code, saved) values (sender_code, 1)
    on conflict (code) do update set saved = c.saved + 1 where c.saved < cfg.sender_limit;
  if not found then
    return jsonb_build_object('status', 'limited');
  end if;

  insert into public.suggestions (kind, message, page_url, source_url, contact_email, holder_name,
    holder_person_id, holder_committee_id, holder_donor_id, stance, policy, bill_id, issue_slug, issue_other)
  values (s.kind, s.message, s.page_url, s.source_url, s.contact_email, s.holder_name,
    s.holder_person_id, s.holder_committee_id, s.holder_donor_id, s.stance, s.policy, s.bill_id, s.issue_slug, s.issue_other);
  return jsonb_build_object('status', 'saved');
end
$$;
comment on function public.submit_suggestion(jsonb, inet) is
  'Saves a reader''s suggestion or report from /suggest, within the limits in suggestion_settings. Returns only whether it was saved.';

-- Access ------------------------------------------------------------------------------

alter table public.suggestion_settings enable row level security;
alter table public.suggestion_window enable row level security;
alter table public.suggestion_senders enable row level security;
revoke all on public.suggestion_settings, public.suggestion_window, public.suggestion_senders from anon, authenticated;

revoke all on function public.tidy_suggestions() from public, anon, authenticated;
grant execute on function public.tidy_suggestions() to service_role;
revoke all on function public.submit_suggestion(jsonb, inet) from public;
grant execute on function public.submit_suggestion(jsonb, inet) to anon, authenticated, service_role;
